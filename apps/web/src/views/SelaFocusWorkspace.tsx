import { useState } from 'react';
import { GlassCard, ProgressBar, TouchButton, UrgencyBadge } from '@sela/ui';
import { computeTaskProgress, type Task } from '@sela/contracts';
import { useAppServices } from '../providers/AppServicesContext';
import { useFocusTimer } from '../hooks/useFocusTimer';
import { pickSelaWork, type SelaPick } from '../lib/sela';
import { formatClock, relativeDueLabel, toIsoDate, urgencyTone } from '../lib/dates';
import { errorMessage } from '../lib/taskActions';
import { AttachmentList } from '../components/AttachmentList';
import { IconCheck, IconPause, IconPlay, IconReset } from '../components/icons';

export const SELA_SLOTS = [15, 25, 45] as const;

export interface SelaFocusWorkspaceProps {
  tasks: Task[];
  onOpenTask: (task: Task) => void;
  onNotice: (message: string) => void;
  onCapture?: () => void;
}

function pinnedPick(task: Task, minutes: number): SelaPick {
  const next = task.subtasks.filter((s) => !s.done).sort((a, b) => a.position - b.position)[0] ?? null;
  return { task, subtask: next, estimatedMinutes: next?.estimatedMinutes ?? minutes, reason: 'Sesi fokus berjalan.' };
}

/** Mode Sela Focus Workspace (Issue #14) — juga dipakai sebagai tab Fokus mobile (#13). */
export function SelaFocusWorkspace({ tasks, onOpenTask, onNotice, onCapture }: SelaFocusWorkspaceProps) {
  const { sync, previews, now } = useAppServices();
  const [slot, setSlot] = useState<number>(25);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useFocusTimer(slot * 60);
  const today = toIsoDate(now());

  const pinned = pinnedId ? tasks.find((t) => t.id === pinnedId && t.status === 'active') : undefined;
  const pick = pinned ? pinnedPick(pinned, slot) : pickSelaWork(tasks, slot, now());

  const start = () => {
    if (pick) setPinnedId(pick.task.id);
    timer.start();
  };

  const reset = () => {
    timer.reset();
    setPinnedId(null);
  };

  const finish = async () => {
    if (!pick) return;
    setError(null);
    try {
      if (pick.subtask) {
        await sync.toggleSubtask(pick.task.id, pick.subtask.id, true);
        onNotice(`Sub-tugas "${pick.subtask.title}" selesai.`);
      } else {
        await sync.updateTask({ id: pick.task.id, version: pick.task.version, status: 'done' });
        onNotice(`"${pick.task.title}" selesai.`);
      }
      reset();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const toggle = async (task: Task, subtaskId: string, done: boolean) => {
    setError(null);
    try {
      await sync.toggleSubtask(task.id, subtaskId, done);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const elapsedRatio = 1 - timer.remaining / (slot * 60);

  return (
    <section className="view focus" aria-labelledby="focus-title">
      <header className="view-head">
        <h1 id="focus-title" className="view-title">
          Mode Sela
        </h1>
        <p className="view-sub">Pilih waktu luang yang kamu punya. Sela Tugas memilihkan satu langkah.</p>
      </header>

      <div className="slot-picker" role="group" aria-label="Pilih slot waktu">
        {SELA_SLOTS.map((m) => (
          <button
            key={m}
            type="button"
            className="slot"
            aria-pressed={slot === m}
            disabled={timer.running}
            onClick={() => {
              setSlot(m);
              setPinnedId(null);
            }}
          >
            Ada sela <span className="sela-tabular">{m}m</span>
          </button>
        ))}
      </div>

      {!pick ? (
        <GlassCard variant="elevated" className="focus-empty">
          <p>Tidak ada tugas aktif untuk dicicil. Nikmati selanya, atau tangkap tugas baru.</p>
          {onCapture && (
            <TouchButton variant="primary" onClick={onCapture}>
              Tangkap cepat
            </TouchButton>
          )}
        </GlassCard>
      ) : (
        <div className="focus-grid">
          <GlassCard variant="elevated" className="focus-main" aria-label="Rekomendasi Mode Sela">
            <div className="focus-rec">
              <UrgencyBadge
                label={relativeDueLabel(pick.task.dueDate, pick.task.dueTime, today)}
                tone={urgencyTone(pick.task.dueDate, today)}
              />
              <h2 className="focus-task" data-testid="sela-task">
                <button type="button" className="link-btn link-btn--title" onClick={() => onOpenTask(pick.task)}>
                  {pick.task.title}
                </button>
              </h2>
              {pick.task.course && <p className="hint">{pick.task.course}</p>}
              <p className="focus-step" data-testid="sela-step">
                {pick.subtask ? (
                  <>
                    Langkah sekarang: <strong>{pick.subtask.title}</strong>{' '}
                    <span className="sela-tabular">({pick.subtask.estimatedMinutes}m)</span>
                  </>
                ) : (
                  <>Kerjakan tugas ini utuh.</>
                )}
              </p>
              <p className="hint">{pick.reason}</p>
            </div>

            <div className="timer" aria-label="Focus timer">
              <div className="timer-ring" style={{ ['--p' as string]: `${Math.round(elapsedRatio * 100)}` }}>
                <span className="timer-value sela-tabular" role="timer" aria-live="off" data-testid="timer">
                  {formatClock(timer.remaining)}
                </span>
              </div>
              {timer.finished && (
                <p className="status-line" role="status">
                  Waktu sela habis. Tandai selesai atau lanjut lagi.
                </p>
              )}
              <div className="timer-controls">
                {timer.running ? (
                  <TouchButton variant="glass" onClick={timer.pause}>
                    <IconPause /> Pause
                  </TouchButton>
                ) : (
                  <TouchButton variant="primary" onClick={start}>
                    <IconPlay /> {timer.remaining < slot * 60 && !timer.finished ? 'Lanjut' : 'Start'}
                  </TouchButton>
                )}
                <TouchButton variant="ghost" onClick={reset}>
                  <IconReset /> Reset
                </TouchButton>
                <TouchButton variant="glass" onClick={() => void finish()}>
                  <IconCheck /> Selesai
                </TouchButton>
              </div>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </GlassCard>

          <div className="focus-side">
            <section className="focus-panel" aria-labelledby="focus-check">
              <h3 id="focus-check" className="section-title">
                Checklist
              </h3>
              <ProgressBar value={computeTaskProgress(pick.task)} label="Progres tugas" />
              {pick.task.subtasks.length === 0 ? (
                <p className="hint">Belum ada sub-tugas. Buka detail untuk memecah tugas.</p>
              ) : (
                <ul className="subtasks">
                  {pick.task.subtasks.map((s) => (
                    <li key={s.id} className="subtask">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={s.done}
                          onChange={(e) => void toggle(pick.task, s.id, e.target.checked)}
                        />
                        <span className={s.done ? 'subtask-title is-done' : 'subtask-title'}>{s.title}</span>
                        <span className="subtask-min sela-tabular">{s.estimatedMinutes}m</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="focus-panel" aria-labelledby="focus-att">
              <h3 id="focus-att" className="section-title">
                Lampiran
              </h3>
              {pick.task.attachments.length === 0 ? (
                <p className="hint">Tidak ada foto atau VN untuk tugas ini.</p>
              ) : (
                <AttachmentList
                  compact
                  items={pick.task.attachments.map((a) => ({
                    id: a.id,
                    name: a.name,
                    mimeType: a.mimeType,
                    sizeBytes: a.sizeBytes,
                    url: a.publicUrl ?? previews.get(a.id)
                  }))}
                />
              )}
            </section>
          </div>
        </div>
      )}
    </section>
  );
}
