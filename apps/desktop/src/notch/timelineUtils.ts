import type { Task } from '@sela/contracts';

export interface TimelineItem {
  task: Task;
  dayOffset: number;
  dayLabel: string;
  urgency: 'urgent' | 'warning' | 'calm';
  countdownLabel: string;
}

const DAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_NAMES_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function toUtcMidnight(isoDate: string): number {
  const parts = isoDate.split('-').map(Number);
  return Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!);
}

export function todayIsoFrom(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDayLabel(isoDate: string, dayOffset: number): string {
  if (dayOffset < 0) return 'Terlewat';
  if (dayOffset === 0) return 'Hari Ini';
  if (dayOffset === 1) return 'Besok';
  const parts = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!));
  const dayName = DAY_NAMES_ID[dt.getUTCDay()] ?? '';
  const monthName = MONTH_NAMES_ID[dt.getUTCMonth()] ?? '';
  return `${dayName} ${parts[2]} ${monthName}`;
}

export function formatCountdown(task: Task, now: Date): string {
  if (!task.dueDate) return 'Inbox';
  const [hourStr, minStr] = (task.dueTime ?? '23:59').split(':');
  const parts = task.dueDate.split('-').map(Number);
  const due = new Date(
    parts[0]!,
    parts[1]! - 1,
    parts[2]!,
    Number(hourStr ?? 23),
    Number(minStr ?? 59),
    0
  );
  const diffMs = due.getTime() - now.getTime();
  if (diffMs <= 0) return 'Lewat tenggat';

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days >= 2) return `H-${days}`;
  if (days === 1) return `1h ${hours}j`;
  if (hours >= 1) return `${hours}j ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function buildClotheslineItems(tasks: Task[], now: Date, maxDays = 7): TimelineItem[] {
  const todayIso = todayIsoFrom(now);
  const todayMs = toUtcMidnight(todayIso);

  return tasks
    .filter((t) => t.status === 'active' && t.deletedAt === null && t.dueDate !== null)
    .map((task) => {
      const dueMs = toUtcMidnight(task.dueDate!);
      const dayOffset = Math.round((dueMs - todayMs) / 86_400_000);
      const urgency: TimelineItem['urgency'] =
        dayOffset <= 1 ? 'urgent' : dayOffset === 2 ? 'warning' : 'calm';

      return {
        task,
        dayOffset,
        dayLabel: formatDayLabel(task.dueDate!, dayOffset),
        urgency,
        countdownLabel: formatCountdown(task, now)
      };
    })
    .filter((item) => item.dayOffset <= maxDays)
    .sort((a, b) => {
      if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
      return (a.task.dueTime ?? '23:59').localeCompare(b.task.dueTime ?? '23:59');
    });
}
