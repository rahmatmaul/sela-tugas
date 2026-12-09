import type { Subtask, Task } from '@sela/contracts';
import { recommendSelaWork } from '@sela/core';

export interface SelaPick {
  task: Task;
  subtask: Subtask | null;
  estimatedMinutes: number;
  reason: string;
}

/**
 * M2 (#19): Menggunakan mesin rekomendasi resmi `recommendSelaWork` dari `@sela/core`,
 * dengan fallback ramah bila tidak ada sub-tugas yang muat persis di slot waktu.
 */
export function pickSelaWork(tasks: Task[], availableMinutes: number, now: Date): SelaPick | null {
  const recommendation = recommendSelaWork(tasks, availableMinutes, now);
  if (recommendation) {
    return recommendation;
  }

  const active = tasks
    .filter((t) => t.status === 'active' && t.deletedAt === null)
    .filter((t) => t.subtasks.length === 0 || t.subtasks.some((s) => !s.done))
    .sort((a, b) =>
      `${a.dueDate ?? '9999-12-31'}T${a.dueTime ?? '23:59'}`.localeCompare(
        `${b.dueDate ?? '9999-12-31'}T${b.dueTime ?? '23:59'}`
      )
    );

  const first = active[0];
  if (!first) return null;
  const nextSub = [...first.subtasks]
    .filter((s) => !s.done)
    .sort((a, b) => a.position - b.position)[0] ?? null;

  return {
    task: first,
    subtask: nextSub,
    estimatedMinutes: availableMinutes,
    reason: `Paling mendesak. Cicil ${availableMinutes} menit dulu, lanjutkan di sela berikutnya.`
  };
}
