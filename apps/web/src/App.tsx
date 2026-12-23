import { useCallback, useEffect, useState } from 'react';
import { FloatingDock, TouchButton, type FloatingDockItem } from '@sela/ui';
import type { Task, ThemeMode } from '@sela/contracts';
import { computeScheduledAlarms, parseIndonesianTaskInput, summarizeTaskMaterial } from '@sela/core';
import {
  consumeAndroidSharedPayload,
  syncAndroidWidgetSummary
} from './bridges/androidAlarmBridge';
import { useAppServices } from './providers/AppServicesContext';
import { useMediaQuery, useSession, useSettings, useTasks } from './hooks/useAppData';
import { applyTheme, readStoredTheme } from './lib/theme';
import { CommandPalette, type AppTab } from './components/CommandPalette';
import { DeadlineRadar } from './components/DeadlineRadar';
import { QuickCaptureSheet } from './components/QuickCaptureSheet';
import { TaskDetailSheet } from './components/TaskDetailSheet';
import {
  IconFocus,
  IconInbox,
  IconPlus,
  IconSearch,
  IconSettings,
  IconTimeline
} from './components/icons';
import { InboxView } from './views/InboxView';
import { SelaFocusWorkspace } from './views/SelaFocusWorkspace';
import { SettingsView } from './views/SettingsView';
import { TimelineView } from './views/TimelineView';

export interface AppProps {
  initialTab?: AppTab;
}

const VALID_TABS: ReadonlySet<string> = new Set(['focus', 'inbox', 'timeline', 'settings']);

function readInitialPairPayload(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const pair = params.get('pair');
  if (!pair) return null;
  return window.location.href;
}

function readInitialTab(fallback: AppTab): AppTab {
  if (typeof window === 'undefined') return fallback;
  const params = new URLSearchParams(window.location.search);
  if (params.get('pair')) return 'settings';
  const param = params.get('tab');
  return param && VALID_TABS.has(param) ? (param as AppTab) : fallback;
}

function readThemeOverride(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('theme');
  return param === 'light' || param === 'dark' || param === 'system' ? param : null;
}

export function App({ initialTab = 'focus' }: AppProps) {
  const { sync, alarmBridge, now } = useAppServices();
  const { tasks } = useTasks();
  const { settings, update: updateSettings } = useSettings();
  const session = useSession();
  const isDesktop = useMediaQuery('(min-width: 768px)', false);

  const [tab, setTab] = useState<AppTab>(() => readInitialTab(initialTab));
  const [pendingPairPayload, setPendingPairPayload] = useState<string | null>(() =>
    readInitialPairPayload()
  );
  const [captureOpen, setCaptureOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );

  const showNotice = useCallback((message: string) => {
    setNotice(message);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const override = readThemeOverride();
    if (override) {
      applyTheme(override);
      return;
    }
    if (settings?.theme) {
      applyTheme(settings.theme);
    } else {
      applyTheme(readStoredTheme());
    }
  }, [settings?.theme]);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // M2 (#19): Push computed adaptive alarms & widget summary to native bridge
  useEffect(() => {
    if (!settings) return;
    const alarms = computeScheduledAlarms(tasks, settings, now());
    void alarmBridge.syncAlarms(alarms);
    syncAndroidWidgetSummary(tasks);
  }, [tasks, settings, alarmBridge, now]);

  // M2 (#19): Drain headless notification actions (Snooze 2h / Done) & Android Share-from-WA
  useEffect(() => {
    const syncNativeIntake = async () => {
      const pendingActions = await alarmBridge.drainPendingActions();
      if (pendingActions.length > 0) {
        const current = await sync.listTasks();
        for (const item of pendingActions) {
          const target = current.find((t) => t.id === item.taskId);
          if (!target) continue;
          if (item.action === 'mark_done' && target.status !== 'done') {
            await sync.updateTask({ id: target.id, version: target.version, status: 'done' });
          } else if (item.action === 'snooze_2h') {
            const snoozedUntil = new Date(
              Date.parse(item.triggeredAt) + 2 * 60 * 60 * 1000
            ).toISOString();
            await sync.updateTask({ id: target.id, version: target.version, snoozedUntil });
          }
        }
      }

      const shared = consumeAndroidSharedPayload();
      if (shared && (shared.text || shared.imageDataUrl)) {
        const parsed = shared.text
          ? summarizeTaskMaterial(shared.text, { now: now(), sourceName: shared.fileName })
          : {
              title: 'Foto dari WhatsApp',
              course: '',
              description: '',
              dueDate: null,
              dueTime: null,
              priority: 'medium' as const,
              estimatedMinutes: 25,
              status: 'inbox' as const,
              subtasks: []
            };
        const created = await sync.createTask({
          title: parsed.title,
          course: parsed.course,
          dueDate: parsed.dueDate,
          dueTime: parsed.dueTime,
          priority: parsed.priority,
          status: parsed.status,
          estimatedMinutes: parsed.estimatedMinutes,
          description: parsed.description || shared.text || '',
          subtasks: parsed.subtasks
        });
        if (shared.imageDataUrl) {
          try {
            const resp = await fetch(shared.imageDataUrl);
            const blob = await resp.blob();
            await sync.uploadAttachment(created.id, {
              name: shared.fileName || 'whatsapp-share.jpg',
              mimeType: shared.mimeType || blob.type || 'image/jpeg',
              sizeBytes: blob.size,
              blob
            });
          } catch {
            /* abaikan jika decode data URL gagal di lingkungan non-browser */
          }
        }
        showNotice(`Kiriman WhatsApp disimpan: "${created.title}".`);
      }
    };

    void syncNativeIntake();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncNativeIntake();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [alarmBridge, sync, now, showNotice]);

  const inboxCount = tasks.filter((t) => t.status === 'inbox').length;
  const activeTask: Task | null = activeTaskId
    ? (tasks.find((t) => t.id === activeTaskId) ?? null)
    : null;

  const dockItems: FloatingDockItem[] = [
    { id: 'focus', label: 'Fokus', icon: <IconFocus /> },
    { id: 'inbox', label: 'Inbox', icon: <IconInbox />, badgeCount: inboxCount },
    { id: 'timeline', label: 'Timeline', icon: <IconTimeline /> },
    { id: 'settings', label: 'Setelan', icon: <IconSettings /> }
  ];

  const handleRadarSelect = (date: string | null) => {
    setSelectedDate(date);
    if (date && tab !== 'timeline') {
      setTab('timeline');
    }
  };

  const showRightRadar = isDesktop && tab !== 'settings';

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      <header className="topbar sela-glass sela-glass--elevated" aria-label="Bilah atas">
        <div className="topbar-brand">
          <span className="brand-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <rect x="2.5" y="2.5" width="19" height="19" rx="6" stroke="currentColor" strokeWidth="1.75" />
              <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.75" />
              <path d="M12 8v4l2.5 1.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
          </span>
          <span className="brand-name">Sela Tugas</span>
          {session.mode === 'guest' && <span className="mode-tag">Lokal</span>}
        </div>

        <nav className="desktop-nav" aria-label="Navigasi desktop">
          {dockItems.map((item) => {
            const active = item.id === tab;
            return (
              <button
                key={item.id}
                type="button"
                className="desktop-nav-item"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id as AppTab)}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>
                  {item.label}
                  {item.badgeCount && item.badgeCount > 0 ? ` (${item.badgeCount})` : ''}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="topbar-actions">
          <TouchButton
            variant="glass"
            className="palette-trigger"
            onClick={() => setPaletteOpen(true)}
            aria-label="Buka Command Palette (Ctrl+K)"
          >
            <IconSearch size={18} />
            <span className="palette-trigger-text">Cari / Perintah</span>
            <kbd className="kbd">Ctrl K</kbd>
          </TouchButton>
          <TouchButton
            variant="primary"
            className="desktop-capture-btn"
            onClick={() => setCaptureOpen(true)}
          >
            <IconPlus size={18} /> Tangkap cepat
          </TouchButton>
        </div>
      </header>

      {offline && (
        <div className="offline-banner" role="status" aria-live="polite">
          Kamu sedang offline. Aplikasi tetap aktif dari cache lokal.
        </div>
      )}

      <div className={`workspace${showRightRadar ? ' workspace--split' : ''}`}>
        <main id="main-content" className="main-col">
          {tab === 'focus' && (
            <SelaFocusWorkspace
              tasks={tasks}
              onOpenTask={(t) => setActiveTaskId(t.id)}
              onNotice={showNotice}
              onCapture={() => setCaptureOpen(true)}
            />
          )}
          {tab === 'inbox' && (
            <InboxView
              tasks={tasks}
              onOpenTask={(t) => setActiveTaskId(t.id)}
              onCapture={() => setCaptureOpen(true)}
              onNotice={showNotice}
            />
          )}
          {tab === 'timeline' && (
            <TimelineView
              tasks={tasks}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              onOpenTask={(t) => setActiveTaskId(t.id)}
              showRadar={!showRightRadar}
            />
          )}
          {tab === 'settings' && (
            <SettingsView
              tasks={tasks}
              settings={settings}
              onUpdateSettings={updateSettings}
              onNotice={showNotice}
              initialPairPayload={pendingPairPayload}
              onPairHandled={() => {
                setPendingPairPayload(null);
                if (typeof window !== 'undefined' && window.location.search.includes('pair=')) {
                  const cleanUrl = new URL(window.location.href);
                  cleanUrl.searchParams.delete('pair');
                  cleanUrl.searchParams.delete('pk');
                  window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
                }
              }}
            />
          )}
        </main>

        {showRightRadar && (
          <aside className="rail-col" aria-label="Radar tenggat">
            <DeadlineRadar
              tasks={tasks}
              now={now()}
              selectedDate={selectedDate}
              onSelectDate={handleRadarSelect}
            />
          </aside>
        )}
      </div>

      {notice && (
        <div className="toast sela-glass sela-glass--elevated" role="status" aria-live="polite">
          {notice}
        </div>
      )}

      <div className="mobile-bottom" aria-label="Navigasi bawah mobile">
        <button
          type="button"
          className="fab sela-touch-btn sela-touch-btn--primary"
          aria-label="Tangkap cepat"
          onClick={() => setCaptureOpen(true)}
        >
          <IconPlus size={22} />
        </button>
        <div className="mobile-dock-wrap">
          <FloatingDock
            items={dockItems}
            activeId={tab}
            onSelect={(id) => setTab(id as AppTab)}
            ariaLabel="Navigasi utama"
          />
        </div>
      </div>

      <QuickCaptureSheet
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        onSaved={showNotice}
      />

      <TaskDetailSheet
        task={activeTask}
        onClose={() => setActiveTaskId(null)}
        onNotice={showNotice}
      />

      <CommandPalette
        open={paletteOpen}
        tasks={tasks}
        onClose={() => setPaletteOpen(false)}
        onSelectTab={setTab}
        onOpenTask={(t) => setActiveTaskId(t.id)}
        onNotice={showNotice}
      />
    </div>
  );
}
