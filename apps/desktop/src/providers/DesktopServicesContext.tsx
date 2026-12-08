import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  MOCK_TASKS_V2,
  createMockAlarmBridge,
  createMockAuthAdapter,
  createMockSyncAdapter,
  type AuthAdapter,
  type NativeAlarmBridge,
  type SyncAdapter,
  type Task
} from '@sela/contracts';
import {
  invokeDrainPendingActions,
  invokePreviewTone,
  invokeSyncAlarms,
  isTauriRuntime
} from '../ipc/notchIpc';

export interface DesktopServices {
  sync: SyncAdapter;
  auth: AuthAdapter;
  alarmBridge: NativeAlarmBridge;
  webAppUrl: string;
}

const DesktopServicesContext = createContext<DesktopServices | null>(null);

export interface DesktopServicesProviderProps {
  seedTasks?: Task[];
  services?: DesktopServices;
  children: ReactNode;
}

export function createDefaultDesktopServices(seedTasks: Task[] = MOCK_TASKS_V2): DesktopServices {
  const alarmBridge: NativeAlarmBridge = isTauriRuntime()
    ? {
        syncAlarms: invokeSyncAlarms,
        previewTone: invokePreviewTone,
        drainPendingActions: invokeDrainPendingActions
      }
    : createMockAlarmBridge();

  return {
    sync: createMockSyncAdapter(seedTasks),
    auth: createMockAuthAdapter(),
    alarmBridge,
    webAppUrl: 'http://127.0.0.1:4317'
  };
}

export function DesktopServicesProvider({
  seedTasks,
  services,
  children
}: DesktopServicesProviderProps) {
  const value = useMemo(
    () => services ?? createDefaultDesktopServices(seedTasks),
    [services, seedTasks]
  );

  return (
    <DesktopServicesContext.Provider value={value}>{children}</DesktopServicesContext.Provider>
  );
}

export function useDesktopServices(): DesktopServices {
  const ctx = useContext(DesktopServicesContext);
  if (!ctx) {
    throw new Error('useDesktopServices harus dipanggil di dalam DesktopServicesProvider.');
  }
  return ctx;
}
