import 'fake-indexeddb/auto';
import { it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { openLocalDb, GUEST_OWNER_ID, saveLocalTask, saveLocalAttachment, listLocalTasks, listLocalAttachments, listPendingMutations } from '../src/db/localDb';
import { buildTask } from '../src/sync/taskUtils';
import { mergeGuestTasksToAccount } from '../src/sync/guestMerge';
import { listRemoteTasks } from '../src/sync/remoteClient';
vi.mock('../src/sync/remoteClient', () => ({ listRemoteTasks: vi.fn() }));

it('merges three guest tasks and one attachment without replacing account data', async () => {
  const db = await openLocalDb('merge-test-' + crypto.randomUUID());
  const client = {} as SupabaseClient;
  const owner = 'account';
  try {
    const old = buildTask({ title: 'Existing cloud task' });
    vi.mocked(listRemoteTasks).mockResolvedValue([old]);
    await saveLocalTask(db, owner, old);
    const tasks = [1, 2, 3].map(n => buildTask({ title: `Guest ${n}` }));
    const task = tasks[0];
    const id = crypto.randomUUID();
    const attachment = { id, taskId: task.id, name: 'note.txt', mimeType: 'text/plain', sizeBytes: 3, storagePath: `guest/${task.id}/${id}` };
    task.attachments = [attachment];
    for (const t of tasks) await saveLocalTask(db, GUEST_OWNER_ID, t);
    await saveLocalAttachment(db, { ...attachment, ownerId: GUEST_OWNER_ID, blob: new Uint8Array([1, 2, 3]) });
    await saveLocalTask(db, GUEST_OWNER_ID, { ...old, title: 'Collision' });
    expect(await mergeGuestTasksToAccount(db, client, owner)).toEqual({ merged: 3, skipped: 1 });
    const account = await listLocalTasks(db, owner);
    expect(account).toHaveLength(4);
    expect(account.find(t => t.id === old.id)).toEqual(old);
    expect(await listLocalAttachments(db, owner, task.id)).toHaveLength(1);
    const pending = await listPendingMutations(db, owner);
    expect(pending.filter(m => m.type === 'create_task')).toHaveLength(3);
    expect(pending.filter(m => m.type === 'upload_attachment')).toHaveLength(1);
    expect(await mergeGuestTasksToAccount(db, client, owner)).toEqual({ merged: 0, skipped: 1 });
  } finally { db.close(); }
});
