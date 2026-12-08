import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { openLocalDb, enqueueMutation, listPendingMutations } from '../src/db/localDb';
import { createMutation, replayOutbox, mergeTaskSnapshots } from '../src/sync/syncEngine';
import { buildTask } from '../src/sync/taskUtils';

describe('offline sync', () => {
  it('retains failed mutations and retries successfully', async () => {
    const db = await openLocalDb('sync-test-' + crypto.randomUUID());
    try {
      const task = buildTask({ title: 'Tugas offline' });
      const mutation = createMutation('account', 'create_task', task, task.id);
      await enqueueMutation(db, mutation);
      const execute = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined);
      expect(await replayOutbox(db, 'account', execute)).toBe(0);
      expect(await listPendingMutations(db, 'account')).toEqual([expect.objectContaining({ id: mutation.id, attempts: 1 })]);
      expect(await replayOutbox(db, 'account', execute)).toBe(1);
      expect(await listPendingMutations(db, 'account')).toEqual([]);
    } finally { db.close(); }
  });
  it('prefers higher version over timestamp', () => {
    const task = buildTask({ title: 'Local' });
    const remote = { ...task, title: 'Remote', version: 2, updatedAt: '2020-01-01T00:00:00.000Z' };
    expect(mergeTaskSnapshots([task], [remote])).toEqual([remote]);
  });
  it('prefers newer updatedAt when versions match', () => {
    const task = buildTask({ title: 'Local' }, new Date('2026-01-01T00:00:00Z'));
    const remote = { ...task, title: 'Remote', updatedAt: '2026-01-02T00:00:00.000Z' };
    expect(mergeTaskSnapshots([task], [remote])).toEqual([remote]);
  });
});
