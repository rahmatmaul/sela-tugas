import type { ReactNode } from 'react';
import { GlassCard, ProgressBar, UrgencyBadge } from '@sela/ui';
import { computeTaskProgress, type Task } from '@sela/contracts';
import { relativeDueLabel, urgencyTone } from '../lib/dates';

export interface TaskCardProps {
  task: Task;
  todayIso: string;
  onOpen: (task: Task) => void;
  action?: ReactNode;
}

const PRIORITY_LABEL = { high: 'Prioritas tinggi', medium: 'Prioritas sedang', low: 'Prioritas rendah' } as const;

export function TaskCard({ task, todayIso, onOpen, action }: TaskCardProps) {
  const progress = computeTaskProgress(task);
  const tone = task.status === 'done' ? 'calm' : urgencyTone(task.dueDate, todayIso);
  const dueLabel = task.status === 'done' ? 'Selesai' : relativeDueLabel(task.dueDate, task.dueTime, todayIso);

  return (
    <GlassCard variant="interactive" className="task-card" role="article" aria-label={task.title}>
      <button type="button" className="task-card-main" onClick={() => onOpen(task)}>
        <span className="task-card-title">{task.title}</span>
        <span className="task-card-meta">
          {task.course && <span className="task-card-course">{task.course}</span>}
          <span className="sela-tabular">{dueLabel}</span>
          {task.attachments.length > 0 && (
            <span className="sela-tabular">{task.attachments.length} lampiran</span>
          )}
        </span>
      </button>
      <div className="task-card-side">
        <UrgencyBadge label={task.status === 'done' ? 'Selesai' : PRIORITY_LABEL[task.priority]} tone={tone} />
        {action}
      </div>
      {task.subtasks.length > 0 && (
        <div className="task-card-progress">
          <ProgressBar value={progress} label={`Sub-tugas ${task.subtasks.filter((s) => s.done).length}/${task.subtasks.length}`} />
        </div>
      )}
    </GlassCard>
  );
}
