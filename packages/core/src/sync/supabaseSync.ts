
import {
  createRemoteClient,
  getRemoteUserId,
  listRemoteTasks,
  type RemoteClientConfig
} from './remoteClient';

import {
  openLocalDb,
  GUEST_OWNER_ID,
  listLocalTasks,
  saveLocalTask
} from '../db/localDb';

import {
  mergeTaskSnapshots
} from './syncEngine';

export function createSyncContext(
  config: RemoteClientConfig
) {
  const client = createRemoteClient(config);
  const database = openLocalDb();

  async function getOwnerId(): Promise<string> {
    return (
      await getRemoteUserId(client)
    ) ?? GUEST_OWNER_ID;
  }

  async function refreshTasks() {
    const db = await database;
    const ownerId = await getOwnerId();

    const localTasks = await listLocalTasks(
      db,
      ownerId,
      true
    );

    if (ownerId === GUEST_OWNER_ID) {
      return listLocalTasks(db, ownerId);
    }

    if (
      typeof navigator !== 'undefined' &&
      !navigator.onLine
    ) {
      return listLocalTasks(db, ownerId);
    }

    const remoteTasks = await listRemoteTasks(
      client,
      ownerId
    );

    const pending = await listPendingMutations(db, ownerId);
    const pendingIds = new Set(pending.map(m => m.taskId));
    const merged = mergeTaskSnapshots(localTasks, remoteTasks).map(task => pendingIds.has(task.id) ? localTasks.find(t => t.id === task.id) ?? task : task);

    for (const task of merged) {
      await saveLocalTask(db, ownerId, task);
    }

    return listLocalTasks(db, ownerId);
  }

  return {
    client,
    database,
    getOwnerId,
    refreshTasks
  };
}


import type {
  CreateTaskInput,
  UpdateTaskInput
} from '@sela/contracts';

import {
  getLocalTask
} from '../db/localDb';

import {
  buildTask,
  applyTaskUpdate,
  softDeleteTask
} from './taskUtils';

import {
  createMutation
} from './syncEngine';

export function createLocalTaskOperations(
  context: ReturnType<typeof createSyncContext>
) {
  async function createTask(input: CreateTaskInput) {
    const db = await context.database;
    const ownerId = await context.getOwnerId();
    const task = buildTask(input);

    const mutation = ownerId === GUEST_OWNER_ID
      ? undefined
      : createMutation(
          ownerId,
          'create_task',
          task,
          task.id
        );

    return saveLocalTask(
      db, ownerId, task, mutation
    );
  }

  async function updateTask(input: UpdateTaskInput) {
    const db = await context.database;
    const ownerId = await context.getOwnerId();

    const existing = await getLocalTask(
      db, ownerId, input.id
    );

    if (!existing) {
      throw new Error('Tugas tidak ditemukan.');
    }

    const task = applyTaskUpdate(existing, input);

    const mutation = ownerId === GUEST_OWNER_ID
      ? undefined
      : createMutation(
          ownerId,
          'update_task',
          task,
          task.id
        );

    return saveLocalTask(
      db, ownerId, task, mutation
    );
  }

  async function deleteTask(id: string): Promise<void> {
    const db = await context.database;
    const ownerId = await context.getOwnerId();

    const existing = await getLocalTask(
      db, ownerId, id
    );

    if (!existing || existing.deletedAt !== null) {
      return;
    }

    const task = softDeleteTask(existing);

    const mutation = ownerId === GUEST_OWNER_ID
      ? undefined
      : createMutation(
          ownerId,
          'delete_task',
          task,
          task.id
        );

    await saveLocalTask(
      db, ownerId, task, mutation
    );
  }

  return {
    listTasks: context.refreshTasks,
    createTask,
    updateTask,
    deleteTask
  };
}


import { TaskSchema } from '@sela/contracts';

import {
  insertRemoteTaskRow,
  updateRemoteTaskRow,
  saveRemoteSubtasks
} from './remoteClient';

import {
  replayOutbox
} from './syncEngine';

import {
  resolveTaskConflict
} from './taskUtils';

export async function syncPendingTasks(
  context: ReturnType<typeof createSyncContext>
): Promise<number> {
  const db = await context.database;
  const ownerId = await context.getOwnerId();

  if (ownerId === GUEST_OWNER_ID) {
    return 0;
  }

  if (
    typeof navigator !== 'undefined' &&
    !navigator.onLine
  ) {
    return 0;
  }

  return replayOutbox(
    db,
    ownerId,
    async (mutation) => {
      if (mutation.type === 'update_settings') {
        await saveRemoteSettings(context.client, ownerId, UserSettingsSchema.parse(mutation.payload));
        return;
      }
      if (mutation.type === 'upload_attachment') {
        await uploadRemoteAttachment(context.client, ownerId, mutation.payload as LocalAttachmentRecord);
        return;
      }
      if (mutation.type === 'remove_attachment') {
        const payload = mutation.payload as { taskId: string; attachmentId: string };
        await removeRemoteAttachment(context.client, ownerId, payload.taskId, payload.attachmentId);
        return;
      }
      if (
        mutation.type !== 'create_task' &&
        mutation.type !== 'update_task' &&
        mutation.type !== 'delete_task'
      ) {
        throw new Error(
          'Jenis perubahan belum didukung.'
        );
      }

      const task = TaskSchema.parse(
        mutation.payload
      );

      const remoteTasks = await listRemoteTasks(
        context.client,
        ownerId
      );

      const remote = remoteTasks.find(
        item => item.id === task.id
      );

      if (!remote) {
        await insertRemoteTaskRow(
          context.client,
          ownerId,
          task
        );

        await saveRemoteSubtasks(
          context.client,
          ownerId,
          task
        );

        return;
      }

      const winner = resolveTaskConflict(
        task,
        remote
      );

      if (winner === remote) {
        if (
          task.version === remote.version &&
          task.updatedAt === remote.updatedAt
        ) {
          await saveRemoteSubtasks(
            context.client,
            ownerId,
            task
          );
        }

        return;
      }

      const updatedTask = {
        ...task,
        version: remote.version + 1
      };

      const success = await updateRemoteTaskRow(
        context.client,
        ownerId,
        updatedTask,
        remote.version
      );

      if (!success) {
        throw new Error(
          'Konflik versi saat sinkronisasi.'
        );
      }

      await saveRemoteSubtasks(
        context.client,
        ownerId,
        updatedTask
      );
    }
  );
}


import { UserSettingsSchema, type SyncAdapter, type Task, type UserSettings, type Attachment } from '@sela/contracts';
import { getLocalSettings, saveLocalSettings, listPendingMutations, type LocalAttachmentRecord } from '../db/localDb';
import { getRemoteSettings, saveRemoteSettings, uploadRemoteAttachment, removeRemoteAttachment } from './remoteClient';
import { mergeGuestTasksToAccount } from './guestMerge';

export function createSupabaseSyncAdapter(config: RemoteClientConfig): SyncAdapter {
  const context = createSyncContext(config);
  const operations = createLocalTaskOperations(context);
  const listeners = new Set<(tasks: Task[]) => void>();
  let running: Promise<void> | undefined;
  let channel: ReturnType<typeof context.client.channel> | undefined;
  let channelOwner: string | undefined;
  const online = () => typeof navigator === 'undefined' || navigator.onLine;

  async function notify() {
    const owner = await context.getOwnerId();
    const tasks = await listLocalTasks(await context.database, owner);
    for (const listener of listeners) listener(tasks);
  }

  function synchronize(): Promise<void> {
    if (running) return running;
    running = (async () => {
      const owner = await context.getOwnerId();
      if (owner !== GUEST_OWNER_ID && online()) {
        await mergeGuestTasksToAccount(await context.database, context.client, owner);
        await syncPendingTasks(context);
        await context.refreshTasks();
      }
      await notify();
    })().catch(error => { console.warn('Sela sync pending', error); }).finally(() => { running = undefined; });
    return running;
  }

  async function connectRealtime() {
    const owner = await context.getOwnerId();
    if (channelOwner === owner && channel) return;
    if (channel) await context.client.removeChannel(channel);
    channel = undefined;
    channelOwner = owner;
    if (owner === GUEST_OWNER_ID) return;
    channel = context.client.channel(`sela-core-${owner}-${crypto.randomUUID()}`);
    for (const table of ['tasks', 'subtasks', 'attachments', 'user_settings']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${owner}` }, () => { void synchronize(); });
    }
    channel.subscribe();
  }
  const kick = () => { void synchronize(); };
  if (typeof window !== 'undefined') window.addEventListener('online', kick);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') kick();
    });
  }
  context.client.auth.onAuthStateChange(() => {
    setTimeout(() => { void connectRealtime().catch(console.warn); kick(); }, 0);
  });
  void connectRealtime().catch(console.warn);

  async function changed<T>(value: T): Promise<T> {
    await notify();
    kick();
    return value;
  }

  const adapter: SyncAdapter = {
    async listTasks() {
      await synchronize();
      return listLocalTasks(await context.database, await context.getOwnerId());
    },
    async createTask(input) { return changed(await operations.createTask(input)); },
    async updateTask(input) { return changed(await operations.updateTask(input)); },
    async deleteTask(id) { await operations.deleteTask(id); await changed(undefined); },
    async toggleSubtask(taskId, subtaskId, done) {
      const task = await getLocalTask(await context.database, await context.getOwnerId(), taskId);
      if (!task || task.deletedAt || !task.subtasks.some(s => s.id === subtaskId)) throw new Error('Subtask tidak ditemukan.');
      return adapter.updateTask({ id: taskId, version: task.version, subtasks: task.subtasks.map(s => s.id === subtaskId ? {...s, done} : s) });
    },
    async uploadAttachment(taskId, file) {
      const db = await context.database;
      const owner = await context.getOwnerId();
      const task = await getLocalTask(db, owner, taskId);
      if (!task || task.deletedAt) throw new Error('Tugas tidak ditemukan.');
      if (task.attachments.length >= 4 || file.sizeBytes < 1 || file.sizeBytes > 6291456 || file.sizeBytes !== (file.blob instanceof Blob ? file.blob.size : file.blob.byteLength)) throw new Error('Batas lampiran terlampaui.');
      const id = crypto.randomUUID();
      const record: LocalAttachmentRecord = { ...file, id, ownerId: owner, taskId };
      const attachment: Attachment = { id, taskId, name: file.name, mimeType: file.mimeType, sizeBytes: file.sizeBytes, storagePath: `${owner}/${encodeURIComponent(taskId)}/${encodeURIComponent(id)}` };
      const updated = TaskSchema.parse({...task, attachments: [...task.attachments, attachment]});
      const tx = db.transaction(['tasks','attachments','outbox'], 'readwrite');
      await tx.objectStore('attachments').put(record);
      await tx.objectStore('tasks').put({ownerId: owner, task: updated});
      if (owner !== GUEST_OWNER_ID) await tx.objectStore('outbox').put(createMutation(owner, 'upload_attachment', record, taskId));
      await tx.done;
      return changed(attachment);
    },
    async removeAttachment(taskId, attachmentId) {
      const db = await context.database;
      const owner = await context.getOwnerId();
      const task = await getLocalTask(db, owner, taskId);
      if (!task || task.deletedAt) return;
      const tx = db.transaction(['tasks','attachments','outbox'], 'readwrite');
      await tx.objectStore('attachments').delete([owner, attachmentId]);
      await tx.objectStore('tasks').put({ownerId: owner, task: TaskSchema.parse({...task, attachments: task.attachments.filter(a => a.id !== attachmentId)})});
      if (owner !== GUEST_OWNER_ID) await tx.objectStore('outbox').put(createMutation(owner, 'remove_attachment', {taskId, attachmentId}, taskId));
      await tx.done;
      await changed(undefined);
    },
    async getSettings() {
      const db = await context.database;
      const owner = await context.getOwnerId();
      if (owner !== GUEST_OWNER_ID && online()) {
        try {
          if (!(await listPendingMutations(db, owner)).some(m => m.type === 'update_settings')) return await saveLocalSettings(db, owner, await getRemoteSettings(context.client, owner));
        } catch { /* use offline cache */ }
      }
      return getLocalSettings(db, owner);
    },
    async updateSettings(patch: Partial<UserSettings>) {
      const db = await context.database;
      const owner = await context.getOwnerId();
      const settings = UserSettingsSchema.parse({...await getLocalSettings(db, owner), ...patch});
      await saveLocalSettings(db, owner, settings, owner === GUEST_OWNER_ID ? undefined : createMutation(owner, 'update_settings', settings));
      return changed(settings);
    },
    subscribe(listener) {
      listeners.add(listener);
      void notify().catch(console.warn);
      return () => { listeners.delete(listener); };
    }
  };
  return adapter;
}
