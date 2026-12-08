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

/**
 * Registry pratinjau lampiran di sisi klien (object URL foto/VN).
 * `SyncAdapter` mock hanya menyimpan metadata, jadi blob disimpan di memori
 * browser agar foto/VN bisa dipratinjau. Pada M2 diganti `publicUrl` Supabase.
 */
export interface AttachmentPreviewStore {
  get(attachmentId: string): string | undefined;
  set(attachmentId: string, blob: Blob): string | undefined;
  remove(attachmentId: string): void;
}

export interface AppServices {
  sync: SyncAdapter;
  auth: AuthAdapter;
  alarmBridge: NativeAlarmBridge;
  previews: AttachmentPreviewStore;
  now: () => Date;
}

export function createPreviewStore(): AttachmentPreviewStore {
  const urls = new Map<string, string>();
  const canCreate = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
  return {
    get: (id) => urls.get(id),
    set: (id, blob) => {
      if (!canCreate) return undefined;
      const url = URL.createObjectURL(blob);
      urls.set(id, url);
      return url;
    },
    remove: (id) => {
      const url = urls.get(id);
      if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
      urls.delete(id);
    }
  };
}

/**
 * M1: membungkus `createMockSyncAdapter(MOCK_TASKS_V2)` dan `createMockAuthAdapter()`
 * dari `@sela/contracts`. Dilarang meng-import `@sela/core` sebelum Phase 2 (#19).
 */
export function createDefaultAppServices(
  seedTasks: Task[] = MOCK_TASKS_V2,
  now: () => Date = () => new Date()
): AppServices {
  return {
    sync: createMockSyncAdapter(seedTasks),
    auth: createMockAuthAdapter(),
    alarmBridge: createMockAlarmBridge(),
    previews: createPreviewStore(),
    now
  };
}

const AppServicesContext = createContext<AppServices | null>(null);

export interface AppServicesProviderProps {
  services?: AppServices;
  seedTasks?: Task[];
  children: ReactNode;
}

export function AppServicesProvider({ services, seedTasks, children }: AppServicesProviderProps) {
  const value = useMemo(() => services ?? createDefaultAppServices(seedTasks), [services, seedTasks]);
  return <AppServicesContext.Provider value={value}>{children}</AppServicesContext.Provider>;
}

export function useAppServices(): AppServices {
  const ctx = useContext(AppServicesContext);
  if (!ctx) {
    throw new Error('useAppServices harus dipanggil di dalam AppServicesProvider.');
  }
  return ctx;
}
