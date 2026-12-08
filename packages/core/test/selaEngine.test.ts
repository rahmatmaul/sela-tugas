import { describe, it, expect } from 'vitest';
import type { Task } from '@sela/contracts';
import { buildTask } from '../src/sync/taskUtils';
import { recommendSelaWork } from '../src/sela/selaEngine';

function makeTask(overrides: Partial<Task> & { id: string }): Task {
  return {
    ...buildTask({ title: overrides.title ?? 'Tugas' }),
    ...overrides
  };
}

describe('recommendSelaWork', () => {
  const now = new Date(2026, 11, 8, 10, 0, 0);

  it('picks earliest dueDate subtask that fits availableMinutes', () => {
    const laterHigh = makeTask({
      id: 'later-high',
      title: 'Tugas Jauh',
      dueDate: '2026-12-12',
      dueTime: '23:59',
      priority: 'high',
      status: 'active',
      subtasks: [
        { id: 's1', taskId: 'later-high', title: 'Sub A', estimatedMinutes: 15, done: false, position: 0 }
      ]
    });
    const soonerMed = makeTask({
      id: 'sooner-med',
      title: 'Tugas Dekat',
      dueDate: '2026-12-09',
      dueTime: '18:00',
      priority: 'medium',
      status: 'active',
      subtasks: [
        { id: 's2', taskId: 'sooner-med', title: 'Sub B1', estimatedMinutes: 45, done: false, position: 0 },
        { id: 's3', taskId: 'sooner-med', title: 'Sub B2', estimatedMinutes: 20, done: false, position: 1 }
      ]
    });

    const rec = recommendSelaWork([laterHigh, soonerMed], 25, now);
    expect(rec).not.toBeNull();
    expect(rec!.task.id).toBe('sooner-med');
    expect(rec!.subtask?.id).toBe('s3');
    expect(rec!.estimatedMinutes).toBe(20);
    expect(rec!.reason.length).toBeGreaterThan(0);
  });

  it('breaks equal deadline ties by higher priority', () => {
    const low = makeTask({
      id: 't-low',
      dueDate: '2026-12-10',
      dueTime: '23:59',
      priority: 'low',
      status: 'active',
      estimatedMinutes: 15
    });
    const high = makeTask({
      id: 't-high',
      dueDate: '2026-12-10',
      dueTime: '23:59',
      priority: 'high',
      status: 'active',
      estimatedMinutes: 15
    });

    const rec = recommendSelaWork([low, high], 25, now);
    expect(rec?.task.id).toBe('t-high');
    expect(rec?.subtask).toBeNull();
  });

  it('breaks equal deadline and priority ties by lower progress', () => {
    const highProgress = makeTask({
      id: 't-75',
      dueDate: '2026-12-10',
      dueTime: '23:59',
      priority: 'high',
      status: 'active',
      subtasks: [
        { id: 'a1', taskId: 't-75', title: '1', estimatedMinutes: 10, done: true, position: 0 },
        { id: 'a2', taskId: 't-75', title: '2', estimatedMinutes: 10, done: true, position: 1 },
        { id: 'a3', taskId: 't-75', title: '3', estimatedMinutes: 10, done: true, position: 2 },
        { id: 'a4', taskId: 't-75', title: '4', estimatedMinutes: 15, done: false, position: 3 }
      ]
    });
    const lowProgress = makeTask({
      id: 't-0',
      dueDate: '2026-12-10',
      dueTime: '23:59',
      priority: 'high',
      status: 'active',
      subtasks: [
        { id: 'b1', taskId: 't-0', title: '1', estimatedMinutes: 15, done: false, position: 0 },
        { id: 'b2', taskId: 't-0', title: '2', estimatedMinutes: 15, done: false, position: 1 }
      ]
    });

    const rec = recommendSelaWork([highProgress, lowProgress], 25, now);
    expect(rec?.task.id).toBe('t-0');
    expect(rec?.subtask?.id).toBe('b1');
  });

  it('skips done, inbox, and soft-deleted tasks', () => {
    const tasks = [
      makeTask({ id: 'done', status: 'done', dueDate: '2026-12-09', estimatedMinutes: 10 }),
      makeTask({ id: 'inbox', status: 'inbox', dueDate: null, estimatedMinutes: 10 }),
      makeTask({
        id: 'deleted',
        status: 'active',
        dueDate: '2026-12-09',
        estimatedMinutes: 10,
        deletedAt: '2026-12-08T00:00:00.000Z'
      })
    ];

    expect(recommendSelaWork(tasks, 45, now)).toBeNull();
  });

  it('returns null when no task or subtask fits availableMinutes', () => {
    const bigTask = makeTask({
      id: 'big',
      status: 'active',
      dueDate: '2026-12-09',
      estimatedMinutes: 60
    });

    expect(recommendSelaWork([bigTask], 15, now)).toBeNull();
  });
});
