import { describe, expect, it } from 'vitest';
import {
  CreateTaskInputSchema,
  LIMITS,
  MOCK_TASKS_V2,
  TaskSchema,
  computeTaskProgress,
  createMockAlarmBridge,
  createMockAuthAdapter,
  createMockSyncAdapter
} from '../src/index';

describe('@sela/contracts schemas & limits', () => {
  it('validates all seeded MOCK_TASKS_V2 items', () => {
    expect(MOCK_TASKS_V2.length).toBeGreaterThanOrEqual(5);
    for (const task of MOCK_TASKS_V2) {
      expect(() => TaskSchema.parse(task)).not.toThrow();
    }
  });

  it('allows null dueDate for inbox tasks but rejects null dueDate for active tasks', () => {
    const inboxResult = CreateTaskInputSchema.safeParse({
      title: 'Foto papan tulis',
      status: 'inbox',
      dueDate: null
    });
    expect(inboxResult.success).toBe(true);

    const activeMissingDue = CreateTaskInputSchema.safeParse({
      title: 'Makalah aktif tanpa tanggal',
      status: 'active',
      dueDate: null
    });
    expect(activeMissingDue.success).toBe(false);
  });

  it('rejects impossible calendar dates and oversized attachments', () => {
    const badDate = CreateTaskInputSchema.safeParse({
      title: 'Tanggal mustahil',
      status: 'active',
      dueDate: '2026-02-30'
    });
    expect(badDate.success).toBe(false);

    const baseTask = MOCK_TASKS_V2[0]!;
    const tooBig = TaskSchema.safeParse({
      ...baseTask,
      attachments: [
        {
          id: 'att-1',
          taskId: baseTask.id,
          name: 'video.mp4',
          mimeType: 'video/mp4',
          sizeBytes: LIMITS.MAX_ATTACHMENT_BYTES + 1,
          storagePath: 'mock/video.mp4'
        }
      ]
    });
    expect(tooBig.success).toBe(false);
  });

  it('computes subtask progress accurately', () => {
    expect(computeTaskProgress(MOCK_TASKS_V2[0]!)).toBe(33);
    expect(computeTaskProgress(MOCK_TASKS_V2[1]!)).toBe(75);
    expect(computeTaskProgress(MOCK_TASKS_V2[4]!)).toBe(100);
  });
});

describe('@sela/contracts mock adapters', () => {
  it('supports CRUD, subtask toggling, attachment limit, and subscriptions', async () => {
    const adapter = createMockSyncAdapter();
    let lastCount = 0;
    const unsub = adapter.subscribe((tasks) => {
      lastCount = tasks.length;
    });

    const created = await adapter.createTask({
      status: 'inbox',
      description: 'Rekam VN dosen'
    });
    expect(created.title).toBe(LIMITS.DEFAULT_INBOX_TITLE);
    expect(created.dueDate).toBeNull();
    expect(lastCount).toBe(MOCK_TASKS_V2.length + 1);

    const toggled = await adapter.toggleSubtask('task-imk-makalah', 'sub-imk-2', true);
    expect(computeTaskProgress(toggled)).toBe(67);

    const fakeBlob = new Uint8Array([1, 2, 3]);
    for (let i = 0; i < LIMITS.MAX_ATTACHMENTS; i++) {
      await adapter.uploadAttachment(created.id, {
        name: `foto-${i}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        blob: fakeBlob
      });
    }
    await expect(
      adapter.uploadAttachment(created.id, {
        name: 'foto-5.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        blob: fakeBlob
      })
    ).rejects.toThrow(/Maksimal 4 lampiran/);

    await adapter.deleteTask(created.id);
    const remaining = await adapter.listTasks();
    expect(remaining.some((t) => t.id === created.id)).toBe(false);
    unsub();
  });

  it('transitions auth adapter cleanly from guest to Email OTP and back', async () => {
    const auth = createMockAuthAdapter();
    expect((await auth.getSession()).mode).toBe('guest');

    await auth.signInWithEmailOtp('maulana@kampus.ac.id');
    await expect(auth.verifyEmailOtp('maulana@kampus.ac.id', 'abc')).rejects.toThrow(/6 digit/);
    const authed = await auth.verifyEmailOtp('maulana@kampus.ac.id', '123456');
    expect(authed.mode).toBe('authenticated');
    expect(authed.email).toBe('maulana@kampus.ac.id');

    await auth.signOut();
    expect((await auth.getSession()).mode).toBe('guest');
  });

  it('drains native pending actions atomically in mock alarm bridge', async () => {
    const bridge = createMockAlarmBridge([
      { taskId: 'task-imk-makalah', action: 'snooze_2h', triggeredAt: '2026-12-08T12:00:00.000Z' }
    ]);
    await bridge.previewTone('urgent');
    expect(bridge.getLastPreviewedTone()).toBe('urgent');

    const firstDrain = await bridge.drainPendingActions();
    expect(firstDrain).toHaveLength(1);
    const secondDrain = await bridge.drainPendingActions();
    expect(secondDrain).toHaveLength(0);
  });
});
