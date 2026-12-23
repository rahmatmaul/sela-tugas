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
import { createTauriAlarmBridge } from '../bridges/tauriAlarmBridge';
import { isTauriRuntime } from '../ipc/notchIpc';

export interface DesktopServices {
  sync: SyncAdapter;
  auth: AuthAdapter;
  alarmBridge: NativeAlarmBridge;
  webAppUrl: string;
  cloudConfigured?: boolean;
  supabaseConfig?: { supabaseUrl: string; supabaseAnonKey: string } | null;
}

const DesktopServicesContext = createContext<DesktopServices | null>(null);

export interface DesktopServicesProviderProps {
  seedTasks?: Task[];
  services?: DesktopServices;
  children: ReactNode;
}

function readSupabaseConfig(): { supabaseUrl: string; supabaseAnonKey: string } | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const supabaseUrl = env?.VITE_SUPABASE_URL?.trim();
  const supabaseAnonKey = env?.VITE_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return { supabaseUrl, supabaseAnonKey };
}

export function createDefaultDesktopServices(seedTasks: Task[] = MOCK_TASKS_V2): DesktopServices {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const webAppUrl = env?.VITE_WEB_APP_URL?.trim() || 'https://rahmatmaul.github.io/sela-tugas/';
  const alarmBridge: NativeAlarmBridge = isTauriRuntime()
    ? createTauriAlarmBridge()
    : createMockAlarmBridge();

  const supabaseConfig = readSupabaseConfig();
  if (supabaseConfig) {
    return {
      sync: createSupabaseSyncAdapter(supabaseConfig),
      auth: createSupabaseAuthAdapter(supabaseConfig),
      alarmBridge,
      webAppUrl,
      cloudConfigured: true,
      supabaseConfig
    };
  }

  return {
    sync: createMockSyncAdapter(seedTasks),
    auth: createMockAuthAdapter(),
    alarmBridge,
    webAppUrl,
    cloudConfigured: false,
    supabaseConfig: null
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
