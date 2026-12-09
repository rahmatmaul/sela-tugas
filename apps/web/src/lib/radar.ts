import type { Task } from '@sela/contracts';
import { addDays, formatDayLabel, toIsoDate } from './dates';

export const RADAR_DAYS = 14;
export const CRASH_THRESHOLD = 3;

export interface RadarDay {
  date: string;
  count: number;
  tasks: Task[];
  crash: boolean;
}

export interface RadarSummary {
  days: RadarDay[];
  crashDays: RadarDay[];
  maxCount: number;
  totalActive: number;
}

/** Kepadatan tugas aktif harian untuk 14 hari ke depan (hari ini termasuk). */
export function computeRadar(tasks: Task[], now: Date, span = RADAR_DAYS): RadarSummary {
  const today = toIsoDate(now);
  const days: RadarDay[] = [];
  for (let i = 0; i < span; i += 1) {
    const date = addDays(today, i);
    const dayTasks = tasks
      .filter((t) => t.status === 'active' && t.deletedAt === null && t.dueDate === date)
      .sort((a, b) => (a.dueTime ?? '23:59').localeCompare(b.dueTime ?? '23:59'));
    days.push({ date, count: dayTasks.length, tasks: dayTasks, crash: dayTasks.length >= CRASH_THRESHOLD });
  }
  return {
    days,
    crashDays: days.filter((d) => d.crash),
    maxCount: days.reduce((max, d) => Math.max(max, d.count), 0),
    totalActive: days.reduce((sum, d) => sum + d.count, 0)
  };
}

export function crashWarningText(day: RadarDay): string {
  return `${formatDayLabel(day.date)} padat (${day.count} tugas) — mulai cicil sekarang`;
}
