use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

pub const SNOOZE_TWO_HOURS_MS: i64 = 2 * 60 * 60 * 1000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledAlarm {
    pub alarm_id: String,
    pub task_id: String,
    pub trigger_at_epoch_ms: i64,
    pub stage: String, // "h3" | "h2" | "h1" | "before_due" | "snooze"
    pub tone: String,  // "gentle" | "medium" | "urgent"
    pub title: String,
    pub body: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedAlarmState {
    alarms: Vec<ScheduledAlarm>,
    delivered_ids: HashSet<String>,
}

#[derive(Debug, Clone)]
pub struct AlarmEngine {
    path: PathBuf,
    state: PersistedAlarmState,
}

impl AlarmEngine {
    pub fn load_or_create(path: impl AsRef<Path>) -> Self {
        let path = path.as_ref().to_path_buf();
        let state = fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<PersistedAlarmState>(&raw).ok())
            .unwrap_or_default();
        Self { path, state }
    }

    pub fn sync_alarms(&mut self, alarms: Vec<ScheduledAlarm>) -> Result<(), String> {
        self.state.alarms = alarms;
        self.persist()
    }

    pub fn alarms(&self) -> &[ScheduledAlarm] {
        &self.state.alarms
    }

    /// Evaluates due alarms deterministically at `now_ms`, marking each fired alarm ID
    /// as delivered before returning so restarts or overlapping ticks never double-fire.
    pub fn evaluate_due(&mut self, now_ms: i64) -> Result<Vec<ScheduledAlarm>, String> {
        let mut fired = Vec::new();
        for alarm in &self.state.alarms {
            if alarm.trigger_at_epoch_ms <= now_ms
                && !self.state.delivered_ids.contains(&alarm.alarm_id)
            {
                self.state.delivered_ids.insert(alarm.alarm_id.clone());
                fired.push(alarm.clone());
            }
        }
        if !fired.is_empty() {
            self.persist()?;
        }
        Ok(fired)
    }

    /// Schedules a local +2 hour snooze alarm immediately when the user clicks Snooze
    /// from an OS notification (even if the UI is hidden/closed).
    pub fn schedule_local_snooze(
        &mut self,
        task_id: &str,
        title: &str,
        now_ms: i64,
    ) -> Result<ScheduledAlarm, String> {
        let trigger_at = now_ms + SNOOZE_TWO_HOURS_MS;
        let snooze = ScheduledAlarm {
            alarm_id: format!("{task_id}:snooze:{trigger_at}"),
            task_id: task_id.to_string(),
            trigger_at_epoch_ms: trigger_at,
            stage: "snooze".into(),
            tone: "medium".into(),
            title: title.to_string(),
            body: "Pengingat tunda 2 jam — saatnya mulai cicil di sela waktu.".into(),
        };
        self.state.alarms.push(snooze.clone());
        self.persist()?;
        Ok(snooze)
    }

    pub fn cancel_task_alarms(&mut self, task_id: &str) -> Result<(), String> {
        self.state.alarms.retain(|a| a.task_id != task_id);
        self.persist()
    }

    fn persist(&self) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Gagal membuat folder alarm: {e}"))?;
        }
        let json = serde_json::to_string_pretty(&self.state)
            .map_err(|e| format!("Gagal serialisasi jadwal alarm: {e}"))?;
        fs::write(&self.path, json).map_err(|e| format!("Gagal menyimpan jadwal alarm: {e}"))
    }
}

pub fn tone_filename(tone: &str) -> &'static str {
    match tone {
        "gentle" => "alarm_1.wav",
        "urgent" => "alarm_3.wav",
        _ => "alarm_2.wav",
    }
}

#[cfg(windows)]
pub fn play_wav_file(path: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_FILENAME, SND_NODEFAULT};

    if !path.exists() {
        return Err(format!("File nada alarm tidak ditemukan: {}", path.display()));
    }
    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let ok = unsafe { PlaySoundW(wide.as_ptr(), std::ptr::null_mut(), SND_FILENAME | SND_ASYNC | SND_NODEFAULT) };
    if ok != 0 {
        Ok(())
    } else {
        Err("Gagal memutar nada alarm Windows.".into())
    }
}

#[cfg(not(windows))]
pub fn play_wav_file(_path: &Path) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_alarm_path(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!("sela-alarm-{name}-{}.json", std::process::id()))
    }

    fn sample_alarm(id: &str, task_id: &str, trigger_ms: i64, tone: &str) -> ScheduledAlarm {
        ScheduledAlarm {
            alarm_id: id.into(),
            task_id: task_id.into(),
            trigger_at_epoch_ms: trigger_ms,
            stage: "h1".into(),
            tone: tone.into(),
            title: "Makalah IMK".into(),
            body: "Tenggat besok pukul 23:59".into(),
        }
    }

    #[test]
    fn fires_once_and_never_double_fires_after_reload() {
        let path = temp_alarm_path("no-double-fire");
        let _ = fs::remove_file(&path);

        let mut engine = AlarmEngine::load_or_create(&path);
        engine
            .sync_alarms(vec![
                sample_alarm("a1", "t1", 10_000, "urgent"),
                sample_alarm("a2", "t2", 20_000, "gentle"),
            ])
            .unwrap();

        let early = engine.evaluate_due(9_999).unwrap();
        assert!(early.is_empty());

        let due = engine.evaluate_due(10_500).unwrap();
        assert_eq!(due.len(), 1);
        assert_eq!(due[0].alarm_id, "a1");

        // Reload from disk and evaluate again -> a1 must NOT re-fire
        let mut reloaded = AlarmEngine::load_or_create(&path);
        let repeat = reloaded.evaluate_due(15_000).unwrap();
        assert!(repeat.is_empty());

        let second = reloaded.evaluate_due(20_000).unwrap();
        assert_eq!(second.len(), 1);
        assert_eq!(second[0].alarm_id, "a2");

        let _ = fs::remove_file(&path);
    }

    #[test]
    fn snooze_schedules_two_hours_later_and_cancel_removes_task_alarms() {
        let path = temp_alarm_path("snooze-cancel");
        let _ = fs::remove_file(&path);

        let mut engine = AlarmEngine::load_or_create(&path);
        let now = 1_765_000_000_000;
        let snoozed = engine
            .schedule_local_snooze("task-imk", "Makalah IMK", now)
            .unwrap();
        assert_eq!(snoozed.trigger_at_epoch_ms, now + SNOOZE_TWO_HOURS_MS);
        assert_eq!(snoozed.stage, "snooze");

        // Not due before +2h
        assert!(engine.evaluate_due(now + SNOOZE_TWO_HOURS_MS - 1).unwrap().is_empty());
        // Due at +2h
        let fired = engine.evaluate_due(now + SNOOZE_TWO_HOURS_MS).unwrap();
        assert_eq!(fired.len(), 1);

        engine.cancel_task_alarms("task-imk").unwrap();
        assert!(engine.alarms().is_empty());

        let _ = fs::remove_file(&path);
    }

    #[test]
    fn maps_adaptive_tones_to_exact_wav_assets() {
        assert_eq!(tone_filename("gentle"), "alarm_1.wav");
        assert_eq!(tone_filename("medium"), "alarm_2.wav");
        assert_eq!(tone_filename("urgent"), "alarm_3.wav");
    }
}
