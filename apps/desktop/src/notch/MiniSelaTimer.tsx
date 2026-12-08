import type { ActiveSelaSession } from './IdlePill';

export interface MiniSelaTimerProps {
  session: ActiveSelaSession;
  onTogglePause: () => void;
  onAddFiveMinutes: () => void;
  onFinishWork: () => void;
  onCancel: () => void;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MiniSelaTimer({
  session,
  onTogglePause,
  onAddFiveMinutes,
  onFinishWork,
  onCancel
}: MiniSelaTimerProps) {
  return (
    <section className="notch-sela-panel" aria-label="Mini Mode Sela">
      <div className="notch-sela-info">
        <span className="notch-course">{session.task.course || 'Mode Sela'}</span>
        <h3 className="notch-sela-title">{session.label}</h3>
        <p className="notch-sela-parent">{session.task.title}</p>
      </div>

      <div className="notch-sela-clock-box">
        <div className="notch-sela-clock sela-tabular" data-testid="mini-sela-clock">
          {formatClock(session.remainingSeconds)}
        </div>
        <div className="notch-sela-controls">
          <button type="button" className="notch-btn notch-btn--subtle" onClick={onTogglePause}>
            {session.paused ? 'Lanjut' : 'Jeda'}
          </button>
          <button type="button" className="notch-btn notch-btn--subtle" onClick={onAddFiveMinutes}>
            +5m
          </button>
          <button type="button" className="notch-btn notch-btn--sela" onClick={onFinishWork}>
            Selesai
          </button>
          <button type="button" className="notch-btn notch-btn--ghost" onClick={onCancel}>
            Tutup
          </button>
        </div>
      </div>
    </section>
  );
}
