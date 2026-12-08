import { describe, expect, it } from 'vitest';
import {
  exportBackupJson,
  exportTasksToIcs,
  parseBackupJson
} from '../src';
import {
  DEFAULT_USER_SETTINGS,
  MOCK_TASKS_V2,
  TaskSchema,
  type Task
} from '@sela/contracts';

const fixedNow = new Date('2026-12-08T10:15:30.000Z');

function task(overrides: Partial<Task> = {}): Task {
  return TaskSchema.parse({
    id: 'task-ics-1',
    title: 'Makalah IMK',
    course: 'Interaksi Manusia & Komputer',
    description: 'Kumpulkan di LMS.',
    dueDate: '2026-12-09',
    dueTime: '23:59',
    priority: 'high',
    status: 'active',
    estimatedMinutes: 75,
    subtasks: [],
    attachments: [],
    snoozedUntil: null,
    version: 1,
    createdAt: '2026-12-08T08:00:00.000Z',
    updatedAt: '2026-12-08T08:00:00.000Z',
    deletedAt: null,
    ...overrides
  });
}

function unfoldIcs(ics: string): string[] {
  return ics.replace(/\r\n[ \t]/g, '').split('\r\n').filter(Boolean);
}

function lineBytes(line: string): number {
  return new TextEncoder().encode(line).length;
}

describe('exportTasksToIcs', () => {
  it('writes the RFC 5545 calendar envelope and a final CRLF', () => {
    const ics = exportTasksToIcs([], { now: fixedNow });
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('PRODID:-//Sela Tugas//v2.0//ID\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('exports only active, undeleted tasks that have a due date', () => {
    const ics = exportTasksToIcs([
      task(),
      task({ id: 'inbox', status: 'inbox', dueDate: null, dueTime: null }),
      task({ id: 'done', status: 'done' }),
      task({ id: 'deleted', deletedAt: '2026-12-08T09:00:00.000Z' }),
      { ...task(), id: 'no-date', dueDate: null, dueTime: null } as Task
    ], { now: fixedNow });
    const unfolded = unfoldIcs(ics).join('\n');

    expect((unfolded.match(/BEGIN:VEVENT/g) ?? [])).toHaveLength(1);
    expect(unfolded).toContain('SUMMARY:Makalah IMK');
    expect(unfolded).not.toContain('SUMMARY:inbox');
    expect(unfolded).not.toContain('SUMMARY:done');
  });

  it('uses a stable UID derived from the task id', () => {
    const first = exportTasksToIcs([task()], { now: fixedNow });
    const second = exportTasksToIcs([task()], { now: fixedNow });
    expect(first).toBe(second);
    expect(first).toContain('UID:7461736b2d6963732d31@sela-tugas.local');
  });

  it('writes DTSTAMP from the supplied clock', () => {
    const ics = exportTasksToIcs([task()], { now: fixedNow });
    expect(ics).toContain('DTSTAMP:20261208T101530Z');
  });

  it('converts a WIB due date and time to UTC', () => {
    const ics = exportTasksToIcs([task({ dueDate: '2026-12-09', dueTime: '09:00' })], { now: fixedNow });
    expect(ics).toContain('DTSTART:20261209T020000Z');
  });

  it('defaults a missing due time to the end of the WIB day', () => {
    const ics = exportTasksToIcs([task({ dueDate: '2026-12-09', dueTime: null })], { now: fixedNow });
    expect(ics).toContain('DTSTART:20261209T165900Z');
  });

  it('sets DTEND one hour after the deadline event starts', () => {
    const ics = exportTasksToIcs([task({ dueDate: '2026-12-09', dueTime: '23:30' })], { now: fixedNow });
    expect(ics).toContain('DTSTART:20261209T163000Z');
    expect(ics).toContain('DTEND:20261209T173000Z');
  });

  it('escapes commas, semicolons, backslashes, and newlines in text values', () => {
    const ics = exportTasksToIcs([
      task({ title: 'A, B; C\\D\nBaris dua', course: 'Kelas, A; B\\C' })
    ], { now: fixedNow });
    const unfolded = unfoldIcs(ics).join('\n');

    expect(unfolded).toContain('SUMMARY:A\\, B\\; C\\\\D\\nBaris dua');
    expect(unfolded).toContain('Mata kuliah: Kelas\\, A\\; B\\\\C');
    expect(ics).not.toContain('\nBaris dua');
  });

  it('includes course, task description, and ordered subtask details', () => {
    const ics = exportTasksToIcs([
      task({
        subtasks: [
          { id: 'b', taskId: 'task-ics-1', title: 'Kirim', estimatedMinutes: 10, done: false, position: 1 },
          { id: 'a', taskId: 'task-ics-1', title: 'Tulis', estimatedMinutes: 20, done: true, position: 0 }
        ]
      })
    ], { now: fixedNow });
    const unfolded = unfoldIcs(ics).join('\n');

    expect(unfolded).toContain('Mata kuliah: Interaksi Manusia & Komputer');
    expect(unfolded).toContain('Kumpulkan di LMS.');
    expect(unfolded.indexOf('- [x] Tulis')).toBeLessThan(unfolded.indexOf('- [ ] Kirim'));
  });

  it('adds a display alarm one hour before the deadline', () => {
    const ics = exportTasksToIcs([task()], { now: fixedNow });
    expect(ics).toContain('BEGIN:VALARM\r\nTRIGGER:-PT1H\r\nACTION:DISPLAY');
    expect(ics).toContain('DESCRIPTION:Tugas jatuh tempo: Makalah IMK');
    expect(ics).toContain('END:VALARM');
  });

  it('escapes the optional calendar name', () => {
    const ics = exportTasksToIcs([], { calendarName: 'Kuliah,;\n2026', now: fixedNow });
    expect(unfoldIcs(ics)).toContain('X-WR-CALNAME:Kuliah\\,\\;\\n2026');
  });

  it('folds long lines at no more than 75 UTF-8 octets', () => {
    const longTitle = '🚀'.repeat(50);
    const ics = exportTasksToIcs([task({ title: longTitle })], { now: fixedNow });
    expect(ics.split('\r\n').filter(Boolean).every((line) => lineBytes(line) <= 75)).toBe(true);
    expect(unfoldIcs(ics)).toContain(`SUMMARY:${longTitle}`);
  });

  it('uses CRLF line endings', () => {
    const ics = exportTasksToIcs([task()], { now: fixedNow });
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('keeps output deterministic for identical input and options', () => {
    const input = [task()];
    expect(exportTasksToIcs(input, { now: fixedNow })).toBe(exportTasksToIcs(input, { now: fixedNow }));
  });

  it('uses the latest task update as a deterministic default DTSTAMP', () => {
    const input = [
      task({ updatedAt: '2026-12-07T10:00:00.000Z' }),
      task({ id: 'newer', updatedAt: '2026-12-08T08:00:00.000Z' })
    ];
    const first = exportTasksToIcs(input);
    const second = exportTasksToIcs(input);
    expect(first).toBe(second);
    expect(first).toContain('DTSTAMP:20261208T080000Z');
  });
});

describe('portable JSON backups', () => {
  it('writes schemaVersion 2, ISO export time, settings, and tasks', () => {
    const json = exportBackupJson([task()], DEFAULT_USER_SETTINGS, fixedNow);
    const payload = JSON.parse(json);
    expect(payload.schemaVersion).toBe(2);
    expect(payload.exportedAt).toBe(fixedNow.toISOString());
    expect(payload.settings).toEqual(DEFAULT_USER_SETTINGS);
    expect(payload.tasks).toHaveLength(1);
  });

  it('serializes tasks in stable id order', () => {
    const json = exportBackupJson([task({ id: 'z' }), task({ id: 'a' })], DEFAULT_USER_SETTINGS, fixedNow);
    const payload = JSON.parse(json);
    expect(payload.tasks.map((item: Task) => item.id)).toEqual(['a', 'z']);
  });

  it('round-trips exported tasks and settings', () => {
    const sourceTasks = [task(), task({ id: 'second', status: 'done', dueDate: '2026-12-10' })];
    const backup = exportBackupJson(sourceTasks, DEFAULT_USER_SETTINGS, fixedNow);
    const parsed = parseBackupJson(backup);
    expect(parsed.tasks).toEqual([...sourceTasks].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
    expect(parsed.settings).toEqual(DEFAULT_USER_SETTINGS);
    expect(parsed.skippedCount).toBe(0);
  });

  it('preserves inbox and deleted tasks in a full portable backup', () => {
    const sourceTasks = [
      task({ id: 'inbox', status: 'inbox', dueDate: null, dueTime: null }),
      task({ id: 'deleted', deletedAt: '2026-12-08T09:00:00.000Z' })
    ];
    const parsed = parseBackupJson(exportBackupJson(sourceTasks, DEFAULT_USER_SETTINGS, fixedNow));
    expect(parsed.tasks.map((item) => item.id)).toEqual(['deleted', 'inbox']);
  });

  it('skips invalid tasks and reports how many were skipped', () => {
    const payload = JSON.parse(exportBackupJson([task()], DEFAULT_USER_SETTINGS, fixedNow));
    payload.tasks.push({ id: 'broken', title: '', status: 'active' });
    const parsed = parseBackupJson(JSON.stringify(payload));
    expect(parsed.tasks).toHaveLength(1);
    expect(parsed.tasks[0]?.id).toBe('task-ics-1');
    expect(parsed.skippedCount).toBe(1);
  });

  it('rejects malformed JSON with a clear Indonesian error', () => {
    expect(() => parseBackupJson('{')).toThrow('File backup bukan JSON yang valid.');
  });

  it('rejects a non-object backup root', () => {
    expect(() => parseBackupJson('[]')).toThrow('Format backup tidak valid.');
  });

  it('rejects an unsupported schema version', () => {
    const payload = JSON.parse(exportBackupJson([], DEFAULT_USER_SETTINGS, fixedNow));
    payload.schemaVersion = 1;
    expect(() => parseBackupJson(JSON.stringify(payload))).toThrow('Versi backup tidak didukung.');
  });

  it('rejects an invalid exportedAt timestamp', () => {
    const payload = JSON.parse(exportBackupJson([], DEFAULT_USER_SETTINGS, fixedNow));
    payload.exportedAt = 'kemarin';
    expect(() => parseBackupJson(JSON.stringify(payload))).toThrow('Waktu ekspor pada backup tidak valid.');
  });

  it('rejects missing or malformed task arrays', () => {
    const payload = JSON.parse(exportBackupJson([], DEFAULT_USER_SETTINGS, fixedNow));
    delete payload.tasks;
    expect(() => parseBackupJson(JSON.stringify(payload))).toThrow('Daftar tugas pada backup tidak valid.');
  });

  it('rejects invalid settings rather than silently applying defaults', () => {
    const payload = JSON.parse(exportBackupJson([], DEFAULT_USER_SETTINGS, fixedNow));
    payload.settings.reminderHour = 25;
    expect(() => parseBackupJson(JSON.stringify(payload))).toThrow('Pengaturan pada backup tidak valid.');
  });

  it('rejects invalid data on export rather than creating a bad backup', () => {
    expect(() => exportBackupJson([task({ title: '' })], DEFAULT_USER_SETTINGS, fixedNow)).toThrow();
  });
});
