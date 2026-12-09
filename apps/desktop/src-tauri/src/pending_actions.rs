use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativePendingAction {
    pub task_id: String,
    pub action: String, // "snooze_2h" | "mark_done"
    pub triggered_at: String,
}

#[derive(Debug, Clone)]
pub struct PendingActionStore {
    path: PathBuf,
    actions: Vec<NativePendingAction>,
}

impl PendingActionStore {
    pub fn load_or_create(path: impl AsRef<Path>) -> Self {
        let path = path.as_ref().to_path_buf();
        let actions = fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<Vec<NativePendingAction>>(&raw).ok())
            .unwrap_or_default();
        Self { path, actions }
    }

    pub fn push(&mut self, action: NativePendingAction) -> Result<(), String> {
        let duplicate = self
            .actions
            .iter()
            .any(|a| a.task_id == action.task_id && a.action == action.action);
        if !duplicate {
            self.actions.push(action);
            self.persist()?;
        }
        Ok(())
    }

    pub fn drain(&mut self) -> Result<Vec<NativePendingAction>, String> {
        let drained = std::mem::take(&mut self.actions);
        self.persist()?;
        Ok(drained)
    }

    pub fn len(&self) -> usize {
        self.actions.len()
    }

    fn persist(&self) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Gagal membuat folder data: {e}"))?;
        }
        let json = serde_json::to_string_pretty(&self.actions)
            .map_err(|e| format!("Gagal serialisasi pending actions: {e}"))?;
        fs::write(&self.path, json).map_err(|e| format!("Gagal menyimpan pending actions: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store_path(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!("sela-test-{name}-{}.json", std::process::id()))
    }

    #[test]
    fn persists_deduplicates_and_drains_atomically() {
        let path = temp_store_path("pending-actions");
        let _ = fs::remove_file(&path);

        let mut store = PendingActionStore::load_or_create(&path);
        store
            .push(NativePendingAction {
                task_id: "task-1".into(),
                action: "snooze_2h".into(),
                triggered_at: "2026-12-08T12:00:00Z".into(),
            })
            .unwrap();
        // Duplicate same task+action should be deduplicated
        store
            .push(NativePendingAction {
                task_id: "task-1".into(),
                action: "snooze_2h".into(),
                triggered_at: "2026-12-08T12:01:00Z".into(),
            })
            .unwrap();
        assert_eq!(store.len(), 1);

        // Reload from disk to confirm persistence
        let mut reloaded = PendingActionStore::load_or_create(&path);
        let first = reloaded.drain().unwrap();
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].task_id, "task-1");

        // Second drain must be empty
        let second = reloaded.drain().unwrap();
        assert!(second.is_empty());

        let _ = fs::remove_file(&path);
    }
}
