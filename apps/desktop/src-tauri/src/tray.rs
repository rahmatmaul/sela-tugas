use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};
use tauri_plugin_autostart::ManagerExt;

pub const MENU_TOGGLE_NOTCH: &str = "toggle_notch";
pub const MENU_OPEN_WEB: &str = "open_web";
pub const MENU_TOGGLE_AUTOSTART: &str = "toggle_autostart";
pub const MENU_QUIT: &str = "quit";

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let toggle_item = MenuItem::with_id(
        app,
        MENU_TOGGLE_NOTCH,
        "Buka / Tutup Sela Notch (Ctrl+Shift+Space)",
        true,
        None::<&str>,
    )?;
    let web_item = MenuItem::with_id(app, MENU_OPEN_WEB, "Buka Web Dashboard", true, None::<&str>)?;
    let autostart_item = MenuItem::with_id(
        app,
        MENU_TOGGLE_AUTOSTART,
        "Aktifkan / Matikan Auto-Start Windows",
        true,
        None::<&str>,
    )?;
    let quit_item = MenuItem::with_id(app, MENU_QUIT, "Keluar Sela Tugas", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&toggle_item, &web_item, &autostart_item, &quit_item])?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Sela Tugas — Sela Notch Aktif")
        .on_menu_event(|app, event| match event.id.as_ref() {
            MENU_TOGGLE_NOTCH => {
                let _ = app.emit("notch://toggle", ());
            }
            MENU_OPEN_WEB => {
                let _ = app.emit("notch://open-web", ());
            }
            MENU_TOGGLE_AUTOSTART => {
                let manager = app.autolaunch();
                if let Ok(enabled) = manager.is_enabled() {
                    if enabled {
                        let _ = manager.disable();
                    } else {
                        let _ = manager.enable();
                    }
                }
            }
            MENU_QUIT => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = tray.app_handle().emit("notch://toggle", ());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}
