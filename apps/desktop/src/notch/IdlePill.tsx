import type { Task } from '@sela/contracts';
import type { TimelineItem } from './timelineUtils';

export interface ActiveSelaSession {
  task: Task;
  subtaskId: string | null;
  label: string;
  remainingSeconds: number;
  paused: boolean;
}

export interface IdlePillProps {
  nearest: TimelineItem | null;
  activeSession: ActiveSelaSession | null;
  onExpand: () => void;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function IdlePill({ nearest, activeSession, onExpand }: IdlePillProps) {
  if (activeSession) {
    return (
      <button
        type="button"
        className="notch-idle-pill"
        onClick={onExpand}
        aria-label="Buka Sela Notch — Mode Sela sedang berjalan"
      >
        <span className="notch-dot notch-dot--active" aria-hidden="true" />
        <span className="notch-idle-clock sela-tabular">
          {formatClock(activeSession.remainingSeconds)}
        </span>
        <span className="notch-idle-title">{activeSession.label}</span>
      </button>
    );
  }

  if (!nearest) {
    return (
      <button
        type="button"
        className="notch-idle-pill"
        onClick={onExpand}
        aria-label="Buka Sela Notch — Tidak ada tenggat mendesak"
      >
        <span className="notch-dot notch-dot--calm" aria-hidden="true" />
        <span className="notch-idle-title">Sela lapang</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className="notch-idle-pill"
      onClick={onExpand}
      aria-label={`Buka Sela Notch — ${nearest.task.title}, ${nearest.countdownLabel}`}
    >
      <span className={`notch-dot notch-dot--${nearest.urgency}`} aria-hidden="true" />
      <span className="notch-idle-title">{nearest.task.title}</span>
      <span className="notch-idle-meta sela-tabular">{nearest.countdownLabel}</span>
    </button>
  );
}
