import type { Subtask, Task } from '@sela/contracts';
import { diffDays, toIsoDate } from './dates';

/**
 * Rekomendasi Mode Sela lokal untuk M1 (UI-only).
 * Mesin resmi `recommendSelaWork` ada di `@sela/core` (#17) dan disambungkan di M2 (#19).
 */
export interface SelaPick {
  task: Task;
  subtask: Subtask | null;
  estimatedMinutes: number;
  reason: string;
}

const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 } as const;

function dueKey(task: Task): string {
  return `${task.dueDate ?? '9999-12-31'}T${task.dueTime ?? '23:59'}`;
}

export function pickSelaWork(tasks: Task[], availableMinutes: number, now: Date): SelaPick | null {
  const today = toIsoDate(now);
  const candidates = tasks
    .filter((t) => t.status === 'active' && t.deletedAt === null)
    .filter((t) => t.subtasks.length === 0 || t.subtasks.some((s) => !s.done))
    .sort((a, b) => {
      const byDue = dueKey(a).localeCompare(dueKey(b));
      if (byDue !== 0) return byDue;
      return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
    });

  for (const task of candidates) {
    const open = [...task.subtasks].filter((s) => !s.done).sort((a, b) => a.position - b.position);
    const fitting = open.find((s) => s.estimatedMinutes <= availableMinutes);
    const days = task.dueDate ? diffDays(today, task.dueDate) : null;
    const dueText =
      days === null ? 'tanpa tenggat' : days <= 0 ? 'tenggat hari ini' : days === 1 ? 'tenggat besok' : `tenggat ${days} hari lagi`;

    if (fitting) {
      return {
        task,
        subtask: fitting,
        estimatedMinutes: fitting.estimatedMinutes,
        reason: `Muat di sela ${availableMinutes} menit, ${dueText}.`
      };
    }
    if (open.length === 0 && task.estimatedMinutes <= availableMinutes) {
      return {
        task,
        subtask: null,
        estimatedMinutes: task.estimatedMinutes,
        reason: `Tugas utuh muat di sela ${availableMinutes} menit, ${dueText}.`
      };
    }
  }

  const first = candidates[0];
  if (!first) return null;
  const next = first.subtasks.filter((s) => !s.done).sort((a, b) => a.position - b.position)[0] ?? null;
  return {
    task: first,
    subtask: next,
    estimatedMinutes: availableMinutes,
    reason: `Paling mendesak. Cicil ${availableMinutes} menit dulu, lanjutkan di sela berikutnya.`
  };
}
