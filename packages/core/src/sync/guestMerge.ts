
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  type LocalDatabase,
  GUEST_OWNER_ID,
  listLocalTasks,
  listLocalAttachments
} from '../db/localDb';

import {
  listRemoteTasks
} from './remoteClient';

import {
  createMutation
} from './syncEngine';

export async function mergeGuestTasksToAccount(
  localDb: LocalDatabase,
  remoteClient: SupabaseClient,
  userId: string
): Promise<{ merged: number; skipped: number }> {
  if (!userId || userId === GUEST_OWNER_ID) {
    throw new Error('Akun pengguna tidak valid.');
  }

  const guestTasks = await listLocalTasks(
    localDb,
    GUEST_OWNER_ID
  );

  const remoteTasks = await listRemoteTasks(
    remoteClient,
    userId
  );

  const accountTasks = await listLocalTasks(
    localDb,
    userId,
    true
  );

  const existingIds = new Set([
    ...remoteTasks.map(task => task.id),
    ...accountTasks.map(task => task.id)
  ]);

  let merged = 0;
  let skipped = 0;

  for (const task of guestTasks) {
    if (existingIds.has(task.id)) {
      skipped++;
      continue;
    }

    const attachments = await listLocalAttachments(
      localDb,
      GUEST_OWNER_ID,
      task.id
    );



    const mutation = createMutation(
      userId,
      'create_task',
      task,
      task.id
    );

    const tx = localDb.transaction(['tasks', 'attachments', 'outbox'], 'readwrite');
    await tx.objectStore('tasks').put({ownerId: userId, task: {...task, attachments: task.attachments.map(a => ({...a, storagePath: `${userId}/${encodeURIComponent(task.id)}/${encodeURIComponent(a.id)}`}))}});
    await tx.objectStore('outbox').put(mutation);
    for (const attachment of attachments) {
      const record = {...attachment, ownerId: userId};
      await tx.objectStore('attachments').put(record);
      const upload = createMutation(userId, 'upload_attachment', record, task.id);
      upload.createdAt = new Date(Date.parse(mutation.createdAt) + 1).toISOString();
      await tx.objectStore('outbox').put(upload);
      await tx.objectStore('attachments').delete([GUEST_OWNER_ID, attachment.id]);
    }
    await tx.objectStore('tasks').delete([GUEST_OWNER_ID, task.id]);
    await tx.done;

    existingIds.add(task.id);
    merged++;
  }

  return { merged, skipped };
}
