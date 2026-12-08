import { computeTaskProgress, type Task } from '@sela/contracts';
import type { TimelineItem } from './timelineUtils';

export interface HangingTaskCardProps {
  item: TimelineItem;
  onStartSela: (task: Task) => void;
  onComplete: (task: Task) => void;
}

export function HangingTaskCard({ item, onStartSela, onComplete }: HangingTaskCardProps) {
  const { task, dayLabel, urgency, countdownLabel } = item;
  const progress = computeTaskProgress(task);

  return (
    <article className="notch-hanging-slot" aria-label={`Tugas ${task.title}`}>
      <div className="notch-rail-anchor">
        <span className={`notch-rail-node notch-rail-node--${urgency}`} aria-hidden="true" />
        <span className="notch-day-label">{dayLabel}</span>
      </div>
      <div className="notch-suspension-cord" aria-hidden="true" />

      <div className={`notch-card notch-card--${urgency}`}>
        <div className="notch-card-head">
          <span className="notch-course">{task.course || 'Umum'}</span>
          <span className={`notch-due-pill notch-due-pill--${urgency} sela-tabular`}>
            {countdownLabel}
          </span>
        </div>

        <h3 className="notch-card-title" title={task.title}>
          {task.title}
        </h3>

        <div className="notch-card-meta">
          <span className="sela-tabular">{task.dueTime ?? '23:59'} WIB</span>
          <span className="sela-tabular">{progress}%</span>
        </div>

        <div className="notch-mini-progress" aria-hidden="true">
          <div className="notch-mini-progress-fill" style={{ width: `${progress}%` }} />
        </div>

        <div className="notch-card-actions">
          <button
            type="button"
            className="notch-btn notch-btn--sela"
            onClick={() => onStartSela(task)}
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M4.25 2.75 13 8l-8.75 5.25V2.75Z" />
            </svg>
            <span>Sela</span>
          </button>
          <button
            type="button"
            className="notch-btn notch-btn--done"
            onClick={() => onComplete(task)}
            aria-label={`Tandai ${task.title} selesai`}
            title="Tandai selesai"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3.5 8.25 6.5 11.25 12.75 4.75"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </article>
  );
}
