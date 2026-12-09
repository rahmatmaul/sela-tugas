pub mod alarm_scheduler;
pub mod hover_watcher;
pub mod notch_window;
pub mod pending_actions;
pub mod tray;

use alarm_scheduler::{play_wav_file, tone_filename, AlarmEngine, ScheduledAlarm};
use chrono::Utc;
use hover_watcher::{read_cursor_position, HoverConfig, HoverStateMachine, HoverTransition};
use notch_window::{compute_top_center_placement, MonitorGeometry};
use pending_actions::{NativePendingAction, PendingActionStore};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt;

const SLEEP_RESUME_THRESHOLD_MS: u64 = 45_000;

pub fn detect_sleep_resume(prev_tick_ms: u64, now_ms: u64) -> bool {
    now_ms.saturating_sub(prev_tick_ms) >= SLEEP_RESUME_THRESHOLD_MS
}

pub fn ensure_first_run_autostart_marker(data_dir: &Path) -> bool {
    let marker = data_dir.join("autostart-initialized");
    if marker.exists() {
        return false;
    }
    let _ = fs::create_dir_all(data_dir);
    let _ = fs::write(&marker, "enabled-on-first-run\n");
    true
}

pub struct DesktopAppState {
    pub hover: Arc<Mutex<HoverStateMachine>>,
    pub alarms: Arc<Mutex<AlarmEngine>>,
    pub pending: Arc<Mutex<PendingActionStore>>,
    pub tones_dir: PathBuf,
}

fn current_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn read_primary_monitor(app: &AppHandle) -> Option<MonitorGeometry> {
    let win = app.get_webview_window("notch")?;
    let monitor = win.primary_monitor().ok().flatten()?;
    let size = monitor.size();
    let pos = monitor.position();
    Some(MonitorGeometry {
        origin_x: pos.x,
        origin_y: pos.y,
        physical_width: size.width,
        physical_height: size.height,
        scale_factor: monitor.scale_factor(),
    })
}

fn apply_notch_geometry(app: &AppHandle, expanded: bool) -> Result<(), String> {
    let win = app
        .get_webview_window("notch")
        .ok_or_else(|| "Window notch tidak ditemukan.".to_string())?;
    let monitor = read_primary_monitor(app).unwrap_or(MonitorGeometry {
        origin_x: 0,
        origin_y: 0,
        physical_width: 1920,
        physical_height: 1080,
        scale_factor: 1.0,
    });
    let placement = compute_top_center_placement(monitor, expanded);

    win.set_size(PhysicalSize::new(
        placement.physical_width,
        placement.physical_height,
    ))
    .map_err(|e| e.to_string())?;
    win.set_position(PhysicalPosition::new(
        placement.physical_x,
        placement.physical_y,
    ))
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn set_notch_state(
    app: AppHandle,
    state: State<'_, DesktopAppState>,
    expanded: bool,
) -> Result<(), String> {
    if let Ok(mut hover) = state.hover.lock() {
        hover.set_expanded(expanded);
    }
    apply_notch_geometry(&app, expanded)
}

#[tauri::command]
fn get_notch_state(state: State<'_, DesktopAppState>) -> bool {
    state
        .hover
        .lock()
        .map(|h| h.is_expanded())
        .unwrap_or(false)
}

#[tauri::command]
fn set_notch_input_lock(state: State<'_, DesktopAppState>, locked: bool) {
    if let Ok(mut hover) = state.hover.lock() {
        hover.set_input_locked(locked);
    }
}

#[tauri::command]
fn sync_alarms(
    state: State<'_, DesktopAppState>,
    alarms: Vec<ScheduledAlarm>,
) -> Result<(), String> {
    let mut engine = state
        .alarms
        .lock()
        .map_err(|_| "Lock alarm gagal.".to_string())?;
    engine.sync_alarms(alarms)
}

#[tauri::command]
fn preview_tone(state: State<'_, DesktopAppState>, tone: String) -> Result<(), String> {
    let path = state.tones_dir.join(tone_filename(&tone));
    play_wav_file(&path)
}

#[tauri::command]
fn drain_pending_actions(
    state: State<'_, DesktopAppState>,
) -> Result<Vec<NativePendingAction>, String> {
    let mut store = state
        .pending
        .lock()
        .map_err(|_| "Lock pending actions gagal.".to_string())?;
    store.drain()
}

#[tauri::command]
fn record_notification_action(
    state: State<'_, DesktopAppState>,
    task_id: String,
    title: String,
    action: String,
) -> Result<(), String> {
    let now_ms = current_epoch_ms() as i64;
    if action == "snooze_2h" {
        if let Ok(mut alarms) = state.alarms.lock() {
            let _ = alarms.schedule_local_snooze(&task_id, &title, now_ms);
        }
    } else if action == "mark_done" {
        if let Ok(mut alarms) = state.alarms.lock() {
            let _ = alarms.cancel_task_alarms(&task_id);
        }
    }

    let mut store = state
        .pending
        .lock()
        .map_err(|_| "Lock pending actions gagal.".to_string())?;
    store.push(NativePendingAction {
        task_id,
        action,
        triggered_at: Utc::now().to_rfc3339(),
    })
}

fn spawn_background_watchers(
    app: AppHandle,
    hover: Arc<Mutex<HoverStateMachine>>,
    alarms: Arc<Mutex<AlarmEngine>>,
    tones_dir: PathBuf,
) {
    // 1. Cursor top-center hover watcher (polls every 45ms with 180ms enter debounce)
    let hover_app = app.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(45));
        if let (Some((cx, cy)), Some(mon)) = (read_cursor_position(), read_primary_monitor(&hover_app)) {
            let transition = hover
                .lock()
                .ok()
                .map(|mut sm| sm.tick(cx, cy, mon, current_epoch_ms()))
                .unwrap_or(HoverTransition::None);
            match transition {
                HoverTransition::Expand => {
                    let _ = apply_notch_geometry(&hover_app, true);
                    let _ = hover_app.emit("notch://hover-enter", ());
                }
                HoverTransition::Collapse => {
                    let _ = apply_notch_geometry(&hover_app, false);
                    let _ = hover_app.emit("notch://hover-leave", ());
                }
                HoverTransition::None => {}
            }
        }
    });

    // 2. Adaptive desktop alarm checker + sleep/resume auto-sync detector (polls every 15s)
    std::thread::spawn(move || {
        let mut last_tick_ms = current_epoch_ms();
        loop {
            std::thread::sleep(Duration::from_secs(15));
            let now_ms = current_epoch_ms();
            if detect_sleep_resume(last_tick_ms, now_ms) {
                let _ = app.emit("notch://wake-sync", ());
            }
            last_tick_ms = now_ms;

            let due = alarms
                .lock()
                .ok()
                .and_then(|mut eng| eng.evaluate_due(now_ms as i64).ok())
                .unwrap_or_default();

            for alarm in due {
                let wav_path = tones_dir.join(tone_filename(&alarm.tone));
                let _ = play_wav_file(&wav_path);
                let _ = app
                    .notification()
                    .builder()
                    .title(&alarm.title)
                    .body(&alarm.body)
                    .show();
                let _ = app.emit("notch://alarm-fired", &alarm);
            }
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed
                        && shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::Space)
                    {
                        let _ = app.emit("notch://toggle", ());
                    }
                })
                .build(),
        )
        .on_window_event(|window, event| {
            // Guard anti-close: Alt+F4 or window close only collapses the notch to idle.
            // Hard quit is ONLY allowed via System Tray -> "Keluar Sela Tugas".
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let app = window.app_handle();
                if let Some(state) = app.try_state::<DesktopAppState>() {
                    if let Ok(mut hover) = state.hover.lock() {
                        hover.set_expanded(false);
                    }
                }
                let _ = apply_notch_geometry(app, false);
                let _ = app.emit("notch://hover-leave", ());
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("sela-tugas-desktop"));
            let tones_dir = app
                .path()
                .resource_dir()
                .map(|r| r.join("assets").join("tones"))
                .unwrap_or_else(|_| PathBuf::from("assets/tones"));

            // Auto-enable Windows startup automatically on first launch so Notch
            // reappears automatically after laptop boot/restart.
            if ensure_first_run_autostart_marker(&data_dir) {
                let _ = app.autolaunch().enable();
            }

            let hover = Arc::new(Mutex::new(HoverStateMachine::new(HoverConfig::default())));
            let alarms = Arc::new(Mutex::new(AlarmEngine::load_or_create(
                data_dir.join("scheduled-alarms.json"),
            )));
            let pending = Arc::new(Mutex::new(PendingActionStore::load_or_create(
                data_dir.join("pending-actions.json"),
            )));

            app.manage(DesktopAppState {
                hover: hover.clone(),
                alarms: alarms.clone(),
                pending,
                tones_dir: tones_dir.clone(),
            });

            // Position notch precisely at top-center on startup & trigger initial sync
            let _ = apply_notch_geometry(&handle, false);
            let _ = handle.emit("notch://wake-sync", ());

            // Register global shortcut Ctrl+Shift+Space (safe from Windows Alt+Space)
            let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
            let _ = app.global_shortcut().register(shortcut);

            // Setup Windows System Tray (contains Hard Quit)
            let _ = tray::setup_tray(&handle);

            // Start background hover & adaptive alarm watchers
            spawn_background_watchers(handle, hover, alarms, tones_dir);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_notch_state,
            get_notch_state,
            set_notch_input_lock,
            sync_alarms,
            preview_tone,
            drain_pending_actions,
            record_notification_action
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan Sela Tugas Desktop");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_laptop_sleep_resume_jump_for_auto_sync() {
        assert!(!detect_sleep_resume(10_000, 25_000)); // normal 15s tick
        assert!(detect_sleep_resume(10_000, 60_000)); // 50s jump -> woke from sleep
    }

    #[test]
    fn enables_autostart_once_on_first_run_only() {
        let dir = std::env::temp_dir().join(format!("sela-autostart-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);

        assert!(ensure_first_run_autostart_marker(&dir));
        // Second launch respects user's tray toggle and does not force re-enable
        assert!(!ensure_first_run_autostart_marker(&dir));

        let _ = fs::remove_dir_all(&dir);
    }
}
