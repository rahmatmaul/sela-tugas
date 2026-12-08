import { useCallback, useEffect, useState } from 'react';
import { FloatingDock, TouchButton, type FloatingDockItem } from '@sela/ui';
import type { Task, ThemeMode } from '@sela/contracts';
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

function readInitialTab(fallback: AppTab): AppTab {
  if (typeof window === 'undefined') return fallback;
  const param = new URLSearchParams(window.location.search).get('tab');
  return param && VALID_TABS.has(param) ? (param as AppTab) : fallback;
}

function readThemeOverride(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('theme');
  return param === 'light' || param === 'dark' || param === 'system' ? param : null;
}

export function App({ initialTab = 'focus' }: AppProps) {
  const { now } = useAppServices();
  const { tasks } = useTasks();
  const { settings, update: updateSettings } = useSettings();
  const session = useSession();
  const isDesktop = useMediaQuery('(min-width: 768px)', false);

  const [tab, setTab] = useState<AppTab>(() => readInitialTab(initialTab));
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
              settings={settings}
              onUpdateSettings={updateSettings}
              onNotice={showNotice}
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
