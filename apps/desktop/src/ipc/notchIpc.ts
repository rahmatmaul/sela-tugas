import type { AlarmTone, NativePendingAction, ScheduledAlarm } from '@sela/contracts';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export async function invokeSetNotchState(expanded: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_notch_state', { expanded });
}

export async function invokeSetNotchInputLock(locked: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_notch_input_lock', { locked });
}

export async function invokeSyncAlarms(alarms: ScheduledAlarm[]): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('sync_alarms', { alarms });
}

export async function invokePreviewTone(tone: AlarmTone): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('preview_tone', { tone });
}

export async function invokeDrainPendingActions(): Promise<NativePendingAction[]> {
  if (!isTauriRuntime()) return [];
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<NativePendingAction[]>('drain_pending_actions');
}

export async function listenNotchEvents(handlers: {
  onToggle: () => void;
  onHoverEnter: () => void;
  onHoverLeave: () => void;
  onWakeSync?: () => void;
}): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  const unlistenToggle = await listen('notch://toggle', handlers.onToggle);
  const unlistenEnter = await listen('notch://hover-enter', handlers.onHoverEnter);
  const unlistenLeave = await listen('notch://hover-leave', handlers.onHoverLeave);
  const unlistenWake = await listen('notch://wake-sync', () => handlers.onWakeSync?.());
  return () => {
    unlistenToggle();
    unlistenEnter();
    unlistenLeave();
    unlistenWake();
  };
}
