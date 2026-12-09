import { LIMITS, type TaskPriority } from '@sela/contracts';
import { parseIndonesianTaskInput } from '@sela/core';

export interface QuickParseResult {
  title: string;
  course: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  estimatedMinutes: number;
  status: 'inbox' | 'active';
}

/**
 * M2 (#19): Mendelegasikan parsing 1-baris bahasa Indonesia langsung ke
 * Smart Indonesian Task Parser resmi di `@sela/core`.
 */
export function parseQuickInput(raw: string, now: Date): QuickParseResult {
  const parsed = parseIndonesianTaskInput(raw, now);
  return {
    title: parsed.title.slice(0, LIMITS.TITLE_MAX),
    course: parsed.course.slice(0, LIMITS.COURSE_MAX),
    dueDate: parsed.dueDate,
    dueTime: parsed.dueTime,
    priority: parsed.priority,
    estimatedMinutes: parsed.estimatedMinutes,
    status: parsed.status
  };
}
