import {
  computeTaskProgress,
  type AlarmTone,
  type NativeAlarmBridge,
  type NativePendingAction,
  type ScheduledAlarm,
  type Task
} from '@sela/contracts';

export interface AndroidSharedPayload {
  text?: string;
  imageDataUrl?: string;
  mimeType?: string;
  fileName?: string;
}

export interface AndroidBridgeV2Window {
  syncAlarms(alarmsJson: string): void;
  previewTone(tone: string): void;
  drainPendingActions(): string;
  consumeSharedPayload?: () => string | null;
  updateWidgetSummary?: (summaryJson: string) => void;
}

declare global {
  interface Window {
    SelaAndroidV2?: AndroidBridgeV2Window;
  }
}

export function hasAndroidBridgeV2(): boolean {
  return typeof window !== 'undefined' && typeof window.SelaAndroidV2?.syncAlarms === 'function';
}

export function createAndroidAlarmBridge(): NativeAlarmBridge {
  return {
    async syncAlarms(alarms: ScheduledAlarm[]): Promise<void> {
      if (!hasAndroidBridgeV2()) return;
      window.SelaAndroidV2!.syncAlarms(JSON.stringify(alarms));
    },
    async previewTone(tone: AlarmTone): Promise<void> {
      if (!hasAndroidBridgeV2()) return;
      window.SelaAndroidV2!.previewTone(tone);
    },
    async drainPendingActions(): Promise<NativePendingAction[]> {
      if (!hasAndroidBridgeV2()) return [];
      try {
        const raw = window.SelaAndroidV2!.drainPendingActions();
        const parsed = JSON.parse(raw || '[]');
        return Array.isArray(parsed) ? (parsed as NativePendingAction[]) : [];
      } catch {
        return [];
      }
    }
  };
}

export function consumeAndroidSharedPayload(): AndroidSharedPayload | null {
  if (typeof window === 'undefined' || typeof window.SelaAndroidV2?.consumeSharedPayload !== 'function') {
    return null;
  }
  try {
    const raw = window.SelaAndroidV2.consumeSharedPayload();
    if (!raw) return null;
    return JSON.parse(raw) as AndroidSharedPayload;
  } catch {
    return null;
  }
}

export function syncAndroidWidgetSummary(tasks: Task[]): void {
  if (typeof window === 'undefined' || typeof window.SelaAndroidV2?.updateWidgetSummary !== 'function') {
    return;
  }
  const active = tasks
    .filter((t) => t.status === 'active' && t.deletedAt === null && t.dueDate !== null)
    .sort((a, b) =>
      `${a.dueDate}T${a.dueTime ?? '23:59'}`.localeCompare(`${b.dueDate}T${b.dueTime ?? '23:59'}`)
    );

  const nearest = active[0];
  if (!nearest) {
    window.SelaAndroidV2.updateWidgetSummary('null');
    return;
  }

  const payload = {
    title: nearest.title,
    course: nearest.course || 'Umum',
    dueLabel: `${nearest.dueDate} · ${nearest.dueTime ?? '23:59'}`,
    progressPercent: computeTaskProgress(nearest),
    activeCount: active.length
  };
  window.SelaAndroidV2.updateWidgetSummary(JSON.stringify(payload));
}
