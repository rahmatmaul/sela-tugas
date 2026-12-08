import {
  TaskSchema,
  UserSettingsSchema,
  type Task,
  type UserSettings
} from '@sela/contracts';

export interface ExportTasksToIcsOptions {
  calendarName?: string;
  now?: Date;
}

export interface ParsedBackup {
  tasks: Task[];
  settings: UserSettings;
  skippedCount: number;
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const physicalLines: string[] = [];
  let current = '';
  let byteLength = 0;

  for (const character of line) {
    const characterBytes = encoder.encode(character).length;
    if (byteLength + characterBytes > 75) {
      physicalLines.push(current);
      current = ' ';
      byteLength = 1;
    }
    current += character;
    byteLength += characterBytes;
  }

  physicalLines.push(current);
  return physicalLines.join('\r\n');
}

function formatUtcDateTime(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function defaultExportTimestamp(tasks: Task[]): Date {
  let latestTimestamp: number | undefined;
  for (const task of tasks) {
    const timestamp = Date.parse(task.updatedAt);
    if (Number.isFinite(timestamp) && (latestTimestamp === undefined || timestamp > latestTimestamp)) {
      latestTimestamp = timestamp;
    }
  }
  return new Date(latestTimestamp ?? 0);
}

function dueTimeAsUtc(dueDate: string, dueTime: string | null): Date {
  const [year, month, day] = dueDate.split('-').map(Number);
  const [hour, minute] = (dueTime ?? '23:59').split(':').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year!, month! - 1, day!);
  date.setUTCHours(hour! - 7, minute!, 0, 0);
  return date;
}

function uidForTask(id: string): string {
  const bytes = new TextEncoder().encode(id);
  const safeId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${safeId}@sela-tugas.local`;
}

function eventDescription(task: Task): string {
  const lines: string[] = [];
  if (task.course) lines.push(`Mata kuliah: ${task.course}`);
  if (task.description) lines.push(task.description);

  const subtasks = [...task.subtasks].sort((a, b) => a.position - b.position);
  if (subtasks.length > 0) {
    lines.push('Sub-tugas:');
    for (const subtask of subtasks) {
      lines.push(`- [${subtask.done ? 'x' : ' '}] ${subtask.title}`);
    }
  }

  return lines.join('\n');
}

function isCalendarTask(task: Task): boolean {
  return task.status === 'active' && task.deletedAt === null && task.dueDate !== null;
}

export function exportTasksToIcs(
  tasks: Task[],
  options: ExportTasksToIcsOptions = {}
): string {
  const now = options.now ?? defaultExportTimestamp(tasks);
  const calendarName = options.calendarName ?? 'Sela Tugas';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sela Tugas//v2.0//ID',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeText(calendarName)}`
  ];

  for (const task of tasks.filter(isCalendarTask)) {
    const start = dueTimeAsUtc(task.dueDate!, task.dueTime);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const description = eventDescription(task);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uidForTask(task.id)}`,
      `DTSTAMP:${formatUtcDateTime(now)}`,
      `DTSTART:${formatUtcDateTime(start)}`,
      `DTEND:${formatUtcDateTime(end)}`,
      `SUMMARY:${escapeText(task.title)}`,
      `DESCRIPTION:${escapeText(description)}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT1H',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(`Tugas jatuh tempo: ${task.title}`)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

function stableTaskOrder(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function exportBackupJson(tasks: Task[], settings: UserSettings, now: Date): string {
  const validatedTasks = tasks.map((task) => TaskSchema.parse(task));
  const validatedSettings = UserSettingsSchema.parse(settings);
  const payload = {
    schemaVersion: 2,
    exportedAt: now.toISOString(),
    settings: validatedSettings,
    tasks: stableTaskOrder(validatedTasks)
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}

function invalidBackup(message: string): Error {
  return new Error(message);
}

export function parseBackupJson(rawJson: string): ParsedBackup {
  let payload: unknown;
  try {
    payload = JSON.parse(rawJson);
  } catch {
    throw invalidBackup('File backup bukan JSON yang valid.');
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw invalidBackup('Format backup tidak valid.');
  }

  const record = payload as Record<string, unknown>;
  if (record.schemaVersion !== 2) {
    throw invalidBackup('Versi backup tidak didukung.');
  }
  if (
    typeof record.exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(record.exportedAt)) ||
    new Date(record.exportedAt).toISOString() !== record.exportedAt
  ) {
    throw invalidBackup('Waktu ekspor pada backup tidak valid.');
  }
  if (!Array.isArray(record.tasks)) {
    throw invalidBackup('Daftar tugas pada backup tidak valid.');
  }

  const settingsResult = UserSettingsSchema.safeParse(record.settings);
  if (!settingsResult.success) {
    throw invalidBackup('Pengaturan pada backup tidak valid.');
  }

  const tasks: Task[] = [];
  let skippedCount = 0;
  for (const candidate of record.tasks) {
    const result = TaskSchema.safeParse(candidate);
    if (result.success) tasks.push(result.data);
    else skippedCount += 1;
  }

  return { tasks, settings: settingsResult.data, skippedCount };
}
