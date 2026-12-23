import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AuthSession, Task } from '@sela/contracts';
import {
  computeScheduledAlarms,
  formatSessionDisplayName,
  parseIndonesianTaskInput
} from '@sela/core';
import {
  invokeSetNotchInputLock,
  invokeSetNotchState,
  listenNotchEvents
} from '../ipc/notchIpc';
import { useDesktopServices } from '../providers/DesktopServicesContext';
import { ClotheslineTimeline } from './ClotheslineTimeline';
import { IdlePill, type ActiveSelaSession } from './IdlePill';
import { MiniSelaTimer } from './MiniSelaTimer';
import { NotchAuthPanel } from './NotchAuthPanel';
import { NotchQuickAdd } from './NotchQuickAdd';
import { buildClotheslineItems, todayIsoFrom } from './timelineUtils';

export interface NotchRootProps {
  initialExpanded?: boolean;
  now?: Date;
}

export function NotchRoot({ initialExpanded = false, now }: NotchRootProps) {
  const {
    sync,
    auth,
    alarmBridge,
    webAppUrl,
    cloudConfigured = false,
    supabaseConfig = null
  } = useDesktopServices();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [session, setSession] = useState<AuthSession>({ mode: 'guest', userId: null, email: null });
  const [authOpen, setAuthOpen] = useState(false);
  const [expanded, setExpanded] = useState(initialExpanded);
  const [activeSession, setActiveSession] = useState<ActiveSelaSession | null>(null);
  const [clockNow, setClockNow] = useState<Date>(() => now ?? new Date());
  const quickAddRef = useRef<HTMLInputElement>(null);

  const effectiveNow = now ?? clockNow;

  // Zero-click auto-sync helper: runs on boot, realtime push from HP,
  // laptop wake-from-sleep, and Wi-Fi reconnect without requiring any manual button.
  const refreshFromSync = useCallback(async () => {
    const [list, settings, pendingActions] = await Promise.all([
      sync.listTasks(),
      sync.getSettings(),
      alarmBridge.drainPendingActions()
    ]);
    setTasks(list);
    void alarmBridge.syncAlarms(computeScheduledAlarms(list, settings, effectiveNow));
    for (const pending of pendingActions) {
      const target = list.find((t) => t.id === pending.taskId);
      if (!target) continue;
      if (pending.action === 'mark_done' && target.status !== 'done') {
        await sync.updateTask({ id: target.id, version: target.version, status: 'done' });
      } else if (pending.action === 'snooze_2h') {
        const snoozeUntil = new Date(Date.parse(pending.triggeredAt) + 2 * 60 * 60 * 1000).toISOString();
        await sync.updateTask({ id: target.id, version: target.version, snoozedUntil: snoozeUntil });
      }
    }
  }, [sync, alarmBridge, effectiveNow]);

  useEffect(() => {
    let active = true;
    void refreshFromSync();
    const unsub = sync.subscribe((next) => {
      if (active) setTasks(next);
    });
    const handleOnline = () => {
      if (active) void refreshFromSync();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      active = false;
      unsub();
      window.removeEventListener('online', handleOnline);
    };
  }, [sync, refreshFromSync]);

  useEffect(() => {
    let active = true;
    void auth.getSession().then((s) => {
      if (active) setSession(s);
    });
    const offAuth = auth.onAuthChange((nextSession) => {
      if (!active) return;
      setSession(nextSession);
      void refreshFromSync();
    });
    return () => {
      active = false;
      offAuth();
    };
  }, [auth, refreshFromSync]);

  // Keep notch locked open while user is typing credentials in the Account panel
  useEffect(() => {
    void invokeSetNotchInputLock(authOpen);
  }, [authOpen]);

  // Live countdown ticker when not pinned to a deterministic test clock
  useEffect(() => {
    if (now) return;
    const id = window.setInterval(() => setClockNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [now]);

  // Mini Mode Sela 1-second ticker
  useEffect(() => {
    if (!activeSession || activeSession.paused) return;
    const id = window.setInterval(() => {
      setActiveSession((prev) => {
        if (!prev || prev.paused) return prev;
        if (prev.remainingSeconds <= 1) {
          return { ...prev, remainingSeconds: 0, paused: true };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeSession?.paused, activeSession?.task.id, activeSession?.subtaskId]);

  const setExpandedSynced = useCallback((next: boolean) => {
    setExpanded(next);
    void invokeSetNotchState(next);
  }, []);

  useEffect(() => {
    let cleanup = () => {};
    void listenNotchEvents({
      onToggle: () => {
        setExpanded((prev) => {
          const next = !prev;
          void invokeSetNotchState(next);
          return next;
        });
      },
      onHoverEnter: () => setExpanded(true),
      onHoverLeave: () => setExpanded(false),
      onWakeSync: () => {
        void refreshFromSync();
      }
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, [refreshFromSync]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && expanded) {
        event.preventDefault();
        setExpandedSynced(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded, setExpandedSynced]);

  const timelineItems = useMemo(
    () => buildClotheslineItems(tasks, effectiveNow, 7),
    [tasks, effectiveNow]
  );

  const handleQuickAdd = async (rawTitle: string): Promise<void> => {
    const parsed = parseIndonesianTaskInput(rawTitle, effectiveNow);
    const dueDate = parsed.dueDate ?? todayIsoFrom(effectiveNow);
    await sync.createTask({
      title: parsed.title,
      course: parsed.course,
      dueDate,
      dueTime: parsed.dueTime ?? '23:59',
      status: 'active',
      priority: parsed.priority,
      estimatedMinutes: parsed.estimatedMinutes
    });
    const [nextTasks, settings] = await Promise.all([sync.listTasks(), sync.getSettings()]);
    void alarmBridge.syncAlarms(computeScheduledAlarms(nextTasks, settings, effectiveNow));
  };

  const handleStartSela = (task: Task) => {
    const nextSubtask = task.subtasks.find((s) => !s.done) ?? null;
    const minutes = nextSubtask?.estimatedMinutes ?? Math.min(25, task.estimatedMinutes || 25);
    setActiveSession({
      task,
      subtaskId: nextSubtask?.id ?? null,
      label: nextSubtask?.title ?? task.title,
      remainingSeconds: minutes * 60,
      paused: false
    });
  };

  const handleCompleteTask = async (task: Task) => {
    await sync.updateTask({
      id: task.id,
      version: task.version,
      status: 'done'
    });
    if (activeSession?.task.id === task.id) {
      setActiveSession(null);
    }
  };

  const handleFinishSelaWork = async () => {
    if (!activeSession) return;
    if (activeSession.subtaskId) {
      await sync.toggleSubtask(activeSession.task.id, activeSession.subtaskId, true);
    } else {
      await handleCompleteTask(activeSession.task);
    }
    setActiveSession(null);
  };

  return (
    <div className="notch-stage">
      <div
        className={`notch-shell ${expanded ? 'notch-shell--expanded' : 'notch-shell--idle'}`}
        data-expanded={expanded ? 'true' : 'false'}
      >
        {!expanded ? (
          <IdlePill
            nearest={timelineItems[0] ?? null}
            activeSession={activeSession}
            onExpand={() => setExpandedSynced(true)}
          />
        ) : (
          <div className="notch-expanded-body">
            <header className="notch-header">
              <div className="notch-brand" title="Sinkron otomatis aktif — data HP langsung masuk">
                <span className="notch-brand-dot" aria-hidden="true" />
                <span>Sela Tugas</span>
              </div>

              <NotchQuickAdd
                inputRef={quickAddRef}
                onAdd={handleQuickAdd}
                onFocusChange={(focused) => void invokeSetNotchInputLock(focused)}
              />

              <div className="notch-header-actions">
                <button
                  type="button"
                  className={`notch-web-link ${session.mode === 'authenticated' ? 'notch-sync-active' : ''}`}
                  onClick={() => setAuthOpen((prev) => !prev)}
                  title={
                    session.mode === 'authenticated'
                      ? `Sinkron aktif: ${formatSessionDisplayName(session.email)}`
                      : 'Hubungkan HP ↔ Laptop via QR 1x atau Email'
                  }
                >
                  {session.mode === 'authenticated' && (
                    <span className="notch-sync-dot" aria-hidden="true" />
                  )}
                  <span>{session.mode === 'authenticated' ? 'Sinkron' : 'Masuk'}</span>
                </button>
                <a
                  href={webAppUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="notch-web-link"
                  title="Buka Web Dashboard"
                >
                  <span>Web</span>
                  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M6 3.5h6.5V10M12.25 3.75 4 12"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
                <button
                  type="button"
                  className="notch-collapse-btn"
                  onClick={() => setExpandedSynced(false)}
                  aria-label="Tutup Sela Notch"
                  title="Lipat notch (Esc)"
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M4 10 8 6l4 4"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            </header>

            {authOpen ? (
              <NotchAuthPanel
                auth={auth}
                session={session}
                cloudConfigured={cloudConfigured}
                supabaseConfig={supabaseConfig}
                webAppUrl={webAppUrl}
                onSyncNow={refreshFromSync}
                onClose={() => setAuthOpen(false)}
              />
            ) : activeSession ? (
              <MiniSelaTimer
                session={activeSession}
                onTogglePause={() =>
                  setActiveSession((prev) => (prev ? { ...prev, paused: !prev.paused } : null))
                }
                onAddFiveMinutes={() =>
                  setActiveSession((prev) =>
                    prev ? { ...prev, remainingSeconds: prev.remainingSeconds + 300 } : null
                  )
                }
                onFinishWork={() => void handleFinishSelaWork()}
                onCancel={() => setActiveSession(null)}
              />
            ) : (
              <ClotheslineTimeline
                items={timelineItems}
                onStartSela={handleStartSela}
                onComplete={(task) => void handleCompleteTask(task)}
                onFocusQuickAdd={() => quickAddRef.current?.focus()}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
