import type { AlarmTone, NativeAlarmBridge, NativePendingAction, ScheduledAlarm } from '@sela/contracts';
import {
  invokeDrainPendingActions,
  invokePreviewTone,
  invokeSyncAlarms,
  isTauriRuntime
} from '../ipc/notchIpc';

export function createTauriAlarmBridge(): NativeAlarmBridge {
  return {
    async syncAlarms(alarms: ScheduledAlarm[]): Promise<void> {
      if (!isTauriRuntime()) return;
      await invokeSyncAlarms(alarms);
    },
    async previewTone(tone: AlarmTone): Promise<void> {
      if (!isTauriRuntime()) return;
      await invokePreviewTone(tone);
    },
    async drainPendingActions(): Promise<NativePendingAction[]> {
      if (!isTauriRuntime()) return [];
      return invokeDrainPendingActions();
    }
  };
}
