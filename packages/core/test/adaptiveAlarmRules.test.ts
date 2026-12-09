import { describe, it, expect } from 'vitest';
import {
  DEFAULT_USER_SETTINGS,
  ScheduledAlarmSchema,
  type Task
} from '@sela/contracts';
import { buildTask } from '../src/sync/taskUtils';
import { computeScheduledAlarms } from '../src/alarms/adaptiveAlarmRules';

function makeActiveTask(overrides: Partial<Task> & { id: string }): Task {
  return {
    ...buildTask({ title: overrides.title ?? 'Makalah IMK', course: 'IMK' }),
    status: 'active',
    dueDate: '2026-12-12',
    dueTime: '23:59',
    ...overrides
  };
}

describe('computeScheduledAlarms', () => {
  const now = new Date(2026, 11, 8, 10, 0, 0);

  it('computes h3, h2, h1, and before_due alarms in chronological order', () => {
    const task = makeActiveTask({ id: 't1', dueDate: '2026-12-12', dueTime: '23:59' });
    const alarms = computeScheduledAlarms([task], DEFAULT_USER_SETTINGS, now);

    expect(alarms.map(a => a.stage)).toEqual(['h3', 'h2', 'h1', 'before_due']);
    expect(alarms.map(a => a.tone)).toEqual(['gentle', 'medium', 'medium', 'urgent']);
    for (const alarm of alarms) {
      expect(() => ScheduledAlarmSchema.parse(alarm)).not.toThrow();
    }
  });

  it('lowers tone to gentle with encouraging copy when progress >= 75%', () => {
    const task = makeActiveTask({
      id: 't-progress',
      dueDate: '2026-12-12',
      dueTime: '23:59',
      subtasks: [
        { id: 's1', taskId: 't-progress', title: '1', estimatedMinutes: 10, done: true, position: 0 },
        { id: 's2', taskId: 't-progress', title: '2', estimatedMinutes: 10, done: true, position: 1 },
        { id: 's3', taskId: 't-progress', title: '3', estimatedMinutes: 10, done: true, position: 2 },
        { id: 's4', taskId: 't-progress', title: '4', estimatedMinutes: 10, done: false, position: 3 }
      ]
    });

    const alarms = computeScheduledAlarms([task], DEFAULT_USER_SETTINGS, now);
    expect(alarms.length).toBe(4);
    expect(alarms.every(a => a.tone === 'gentle')).toBe(true);
    expect(alarms[0]!.body).toContain('75%');
  });

  it('respects snoozedUntil > now by emitting snooze and skipping earlier alarms', () => {
    const snoozeTarget = new Date(2026, 11, 10, 21, 0, 0); // after h3 (Dec 9 19:00) and h2 (Dec 10 19:00)
    const task = makeActiveTask({
      id: 't-snooze',
      dueDate: '2026-12-12',
      dueTime: '23:59',
      snoozedUntil: snoozeTarget.toISOString()
    });

    const alarms = computeScheduledAlarms([task], DEFAULT_USER_SETTINGS, now);
    expect(alarms.map(a => a.stage)).toEqual(['snooze', 'h1', 'before_due']);
    expect(alarms[0]!.triggerAtEpochMs).toBe(snoozeTarget.getTime());
  });

  it('skips done, inbox, and soft-deleted tasks', () => {
    const tasks: Task[] = [
      makeActiveTask({ id: 'done', status: 'done' }),
      makeActiveTask({ id: 'inbox', status: 'inbox', dueDate: null }),
      makeActiveTask({ id: 'deleted', deletedAt: '2026-12-08T01:00:00.000Z' })
    ];

    expect(computeScheduledAlarms(tasks, DEFAULT_USER_SETTINGS, now)).toEqual([]);
  });

  it('returns empty array when reminderEnabled is false', () => {
    const task = makeActiveTask({ id: 't1' });
    const alarms = computeScheduledAlarms(
      [task],
      { ...DEFAULT_USER_SETTINGS, reminderEnabled: false },
      now
    );

    expect(alarms).toEqual([]);
  });

  it('handles year-end rollover cleanly for H-3/H-2/H-1', () => {
    const yearEndNow = new Date(2026, 11, 28, 10, 0, 0);
    const task = makeActiveTask({ id: 'ny', dueDate: '2027-01-01', dueTime: '20:00' });
    const alarms = computeScheduledAlarms([task], DEFAULT_USER_SETTINGS, yearEndNow);

    expect(alarms.map(a => a.stage)).toEqual(['h3', 'h2', 'h1', 'before_due']);
    expect(new Date(alarms[0]!.triggerAtEpochMs).getFullYear()).toBe(2026);
    expect(new Date(alarms[0]!.triggerAtEpochMs).getMonth()).toBe(11);
    expect(new Date(alarms[0]!.triggerAtEpochMs).getDate()).toBe(29);
  });
});
