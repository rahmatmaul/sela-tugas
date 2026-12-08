import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

import {
  DEFAULT_USER_SETTINGS,
  TaskSchema,
  UserSettingsSchema,
  type Task,
  type UserSettings
} from '@sela/contracts';

export type MutationType =
  | 'create_task'
  | 'update_task'
  | 'delete_task'
  | 'upload_attachment'
  | 'remove_attachment'
  | 'update_settings';

export interface OutboxMutation {
  id: string;
  ownerId: string;
  type: MutationType;
  taskId?: string;
  payload: unknown;
  createdAt: string;
  attempts: number;
}

export interface LocalTaskRecord {
  ownerId: string;
  task: Task;
}

export interface LocalAttachmentRecord {
  ownerId: string;
  id: string;
  taskId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob | Uint8Array;
}

interface SelaDatabase extends DBSchema {
  tasks: {
    key: [string, string];
    value: LocalTaskRecord;
    indexes: {
      'by-owner': string;
    };
  };

  settings: {
    key: string;
    value: {
      ownerId: string;
      settings: UserSettings;
    };
  };

  outbox: {
    key: string;
    value: OutboxMutation;
    indexes: {
      'by-owner': string;
    };
  };

  attachments: {
    key: [string, string];
    value: LocalAttachmentRecord;
    indexes: {
      'by-owner': string;
      'by-task': [string, string];
    };
  };
}

export type LocalDatabase = IDBPDatabase<SelaDatabase>;

export const GUEST_OWNER_ID = 'guest';

export async function openLocalDb(
  name = 'sela-tugas-v2'
): Promise<LocalDatabase> {
  return openDB<SelaDatabase>(name, 1, {
    upgrade(db) {
      const tasks = db.createObjectStore('tasks', {
        keyPath: ['ownerId', 'task.id']
      });

      tasks.createIndex('by-owner', 'ownerId');

      db.createObjectStore('settings', {
        keyPath: 'ownerId'
      });

      const outbox = db.createObjectStore('outbox', {
        keyPath: 'id'
      });

      outbox.createIndex('by-owner', 'ownerId');

      const attachments = db.createObjectStore(
        'attachments',
        {
          keyPath: ['ownerId', 'id']
        }
      );

      attachments.createIndex('by-owner', 'ownerId');

      attachments.createIndex(
        'by-task',
        ['ownerId', 'taskId']
      );
    }
  });
}

export async function listLocalTasks(
  db: LocalDatabase,
  ownerId: string = GUEST_OWNER_ID,
  includeDeleted = false
): Promise<Task[]> {
  const records = await db.getAllFromIndex(
    'tasks',
    'by-owner',
    ownerId
  );

  return records
    .map((record) => record.task)
    .filter((task) => includeDeleted || task.deletedAt === null)
    .sort((a, b) => {
      if (a.dueDate && b.dueDate) {
        const comparison = (
          `${a.dueDate}T${a.dueTime ?? '23:59'}`
        ).localeCompare(
          `${b.dueDate}T${b.dueTime ?? '23:59'}`
        );

        if (comparison !== 0) return comparison;
      } else if (a.dueDate) {
        return -1;
      } else if (b.dueDate) {
        return 1;
      }

      return a.createdAt.localeCompare(b.createdAt);
    });
}

export async function getLocalTask(
  db: LocalDatabase,
  ownerId: string,
  taskId: string
): Promise<Task | undefined> {
  const record = await db.get(
    'tasks',
    [ownerId, taskId]
  );

  return record?.task;
}

export async function saveLocalTask(
  db: LocalDatabase,
  ownerId: string,
  task: Task,
  mutation?: OutboxMutation
): Promise<Task> {
  const validated = TaskSchema.parse(task);

  if (
    mutation &&
    (
      mutation.ownerId !== ownerId ||
      mutation.taskId !== task.id
    )
  ) {
    throw new Error('Identitas perubahan tidak sesuai.');
  }

  const tx = db.transaction(
    ['tasks', 'outbox'],
    'readwrite'
  );

  await tx.objectStore('tasks').put({
    ownerId,
    task: validated
  });

  if (mutation) {
    await tx.objectStore('outbox').put(mutation);
  }

  await tx.done;

  return validated;
}

export async function getLocalSettings(
  db: LocalDatabase,
  ownerId: string = GUEST_OWNER_ID
): Promise<UserSettings> {
  const record = await db.get('settings', ownerId);

  return record?.settings ?? {
    ...DEFAULT_USER_SETTINGS
  };
}

export async function saveLocalSettings(
  db: LocalDatabase,
  ownerId: string,
  settings: UserSettings,
  mutation?: OutboxMutation
): Promise<UserSettings> {
  const validated = UserSettingsSchema.parse(settings);

  if (mutation && mutation.ownerId !== ownerId) {
    throw new Error('Identitas perubahan tidak sesuai.');
  }

  const tx = db.transaction(
    ['settings', 'outbox'],
    'readwrite'
  );

  await tx.objectStore('settings').put({
    ownerId,
    settings: validated
  });

  if (mutation) {
    await tx.objectStore('outbox').put(mutation);
  }

  await tx.done;

  return validated;
}

export async function enqueueMutation(
  db: LocalDatabase,
  mutation: OutboxMutation
): Promise<void> {
  await db.put('outbox', mutation);
}

export async function listPendingMutations(
  db: LocalDatabase,
  ownerId: string
): Promise<OutboxMutation[]> {
  const mutations = await db.getAllFromIndex(
    'outbox',
    'by-owner',
    ownerId
  );

  return mutations.sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt)
  );
}

export async function removeMutation(
  db: LocalDatabase,
  mutationId: string
): Promise<void> {
  await db.delete('outbox', mutationId);
}

export async function incrementMutationAttempts(
  db: LocalDatabase,
  mutationId: string
): Promise<void> {
  const tx = db.transaction('outbox', 'readwrite');

  const mutation = await tx.store.get(mutationId);

  if (mutation) {
    await tx.store.put({
      ...mutation,
      attempts: mutation.attempts + 1
    });
  }

  await tx.done;
}

export async function saveLocalAttachment(
  db: LocalDatabase,
  attachment: LocalAttachmentRecord
): Promise<void> {
  await db.put('attachments', attachment);
}

export async function listLocalAttachments(
  db: LocalDatabase,
  ownerId: string,
  taskId: string
): Promise<LocalAttachmentRecord[]> {
  return db.getAllFromIndex(
    'attachments',
    'by-task',
    [ownerId, taskId]
  );
}

export async function removeLocalAttachment(
  db: LocalDatabase,
  ownerId: string,
  attachmentId: string
): Promise<void> {
  await db.delete(
    'attachments',
    [ownerId, attachmentId]
  );
}