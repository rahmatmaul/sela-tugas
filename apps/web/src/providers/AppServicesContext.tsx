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
import { createSupabaseAuthAdapter, createSupabaseSyncAdapter } from '@sela/core';
import { createAndroidAlarmBridge, hasAndroidBridgeV2 } from '../bridges/androidAlarmBridge';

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
  cloudConfigured: boolean;
  supabaseConfig?: { supabaseUrl: string; supabaseAnonKey: string } | null;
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

function readSupabaseConfig(): { supabaseUrl: string; supabaseAnonKey: string } | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const supabaseUrl = env?.VITE_SUPABASE_URL?.trim();
  const supabaseAnonKey = env?.VITE_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return { supabaseUrl, supabaseAnonKey };
}

/**
 * M2 (#19): Menghubungkan UI ke Live `@sela/core` (Supabase + IndexedDB offline-first)
 * saat `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` tersedia, serta otomatis
 * memakai `window.SelaAndroidV2` saat berjalan di dalam Android WebView.
 */
export function createDefaultAppServices(
  seedTasks: Task[] = MOCK_TASKS_V2,
  now: () => Date = () => new Date()
): AppServices {
  const supabaseConfig = readSupabaseConfig();
  const alarmBridge = hasAndroidBridgeV2()
    ? createAndroidAlarmBridge()
    : createMockAlarmBridge();

  if (supabaseConfig) {
    return {
      sync: createSupabaseSyncAdapter(supabaseConfig),
      auth: createSupabaseAuthAdapter(supabaseConfig),
      alarmBridge,
      previews: createPreviewStore(),
      now,
      cloudConfigured: true,
      supabaseConfig
    };
  }

  return {
    sync: createMockSyncAdapter(seedTasks),
    auth: createMockAuthAdapter(),
    alarmBridge,
    previews: createPreviewStore(),
    now,
    cloudConfigured: false,
    supabaseConfig: null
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
