import {
  LIMITS,
  type SelaRecommendation,
  type Subtask,
  type Task,
  type TaskPriority
} from '@sela/contracts';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1
};

const PRIORITY_LABEL_ID: Record<TaskPriority, string> = {
  high: 'tinggi',
  medium: 'sedang',
  low: 'rendah'
};

function parseDueEpochMs(task: Task): number {
  if (!task.dueDate) return Number.POSITIVE_INFINITY;
  const parts = task.dueDate.split('-').map(Number);
  const year = parts[0]!;
  const month = parts[1]! - 1;
  const day = parts[2]!;
  const [hourStr, minStr] = (task.dueTime ?? LIMITS.DEFAULT_DUE_TIME).split(':');
  return new Date(year, month, day, Number(hourStr), Number(minStr), 0, 0).getTime();
}

function getTaskProgress(task: Task): number {
  if (task.subtasks.length === 0) return 0;
  const doneCount = task.subtasks.filter(s => s.done).length;
  return doneCount / task.subtasks.length;
}

function formatDueLabel(task: Task, now: Date): string {
  if (!task.dueDate) return 'tanpa tenggat';
  const dueMs = parseDueEpochMs(task);
  const diffHours = Math.round((dueMs - now.getTime()) / (60 * 60 * 1000));
  if (diffHours <= 0) return 'sudah lewat tenggat';
  if (diffHours < 24) return `${diffHours} jam lagi`;
  const diffDays = Math.ceil(diffHours / 24);
  return `${diffDays} hari lagi`;
}

interface Candidate {
  task: Task;
  subtask: Subtask | null;
  estimatedMinutes: number;
  dueEpochMs: number;
  priorityRank: number;
  progress: number;
}

export function recommendSelaWork(
  tasks: Task[],
  availableMinutes: number,
  now: Date
): SelaRecommendation | null {
  if (!Number.isFinite(availableMinutes) || availableMinutes <= 0) {
    return null;
  }

  const candidates: Candidate[] = [];

  for (const task of tasks) {
    if (task.deletedAt !== null || task.status !== 'active') {
      continue;
    }

    const dueEpochMs = parseDueEpochMs(task);
    const priorityRank = PRIORITY_RANK[task.priority];
    const progress = getTaskProgress(task);

    if (task.subtasks.length > 0) {
      const fittingSubtask = [...task.subtasks]
        .filter(sub => !sub.done && sub.estimatedMinutes <= availableMinutes)
        .sort((a, b) => a.position - b.position)[0];

      if (fittingSubtask) {
        candidates.push({
          task,
          subtask: fittingSubtask,
          estimatedMinutes: fittingSubtask.estimatedMinutes,
          dueEpochMs,
          priorityRank,
          progress
        });
      }
    } else if (task.estimatedMinutes <= availableMinutes) {
      candidates.push({
        task,
        subtask: null,
        estimatedMinutes: task.estimatedMinutes,
        dueEpochMs,
        priorityRank,
        progress
      });
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (a.dueEpochMs !== b.dueEpochMs) return a.dueEpochMs - b.dueEpochMs;
    if (a.priorityRank !== b.priorityRank) return b.priorityRank - a.priorityRank;
    if (a.progress !== b.progress) return a.progress - b.progress;
    const posA = a.subtask?.position ?? 0;
    const posB = b.subtask?.position ?? 0;
    if (posA !== posB) return posA - posB;
    return a.task.id.localeCompare(b.task.id);
  });

  const best = candidates[0]!;
  const dueLabel = formatDueLabel(best.task, now);
  const progressPct = Math.round(best.progress * 100);
  const priorityLabel = PRIORITY_LABEL_ID[best.task.priority];

  const reason = best.dueEpochMs - now.getTime() <= 24 * 60 * 60 * 1000
    ? `Tenggat ${dueLabel}, prioritas ${priorityLabel}, pas untuk sela ${availableMinutes} menit.`
    : `Prioritas ${priorityLabel} dengan tenggat ${dueLabel} (progres ${progressPct}%), muat dalam ${availableMinutes} menit.`;

  return {
    task: best.task,
    subtask: best.subtask,
    estimatedMinutes: best.estimatedMinutes,
    reason
  };
}
