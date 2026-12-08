
import type { Task } from '@sela/contracts';

import {
  type LocalDatabase,
  type MutationType,
  type OutboxMutation,
  listPendingMutations,
  removeMutation,
  incrementMutationAttempts
} from '../db/localDb';

import {
  resolveTaskConflict
} from './taskUtils';

export function createMutation(
  ownerId: string,
  type: MutationType,
  payload: unknown,
  taskId?: string
): OutboxMutation {
  return {
    id: crypto.randomUUID(),
    ownerId,
    type,
    taskId,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0
  };
}

export async function replayOutbox(
  db: LocalDatabase,
  ownerId: string,
  execute: (mutation: OutboxMutation) => Promise<void>
): Promise<number> {
  const mutations = await listPendingMutations(
    db,
    ownerId
  );

  let completed = 0;

  for (const mutation of mutations) {
    try {
      await execute(mutation);
      await removeMutation(db, mutation.id);
      completed++;
    } catch {
      await incrementMutationAttempts(
        db,
        mutation.id
      );

      break;
    }
  }

  return completed;
}

export function mergeTaskSnapshots(
  localTasks: Task[],
  remoteTasks: Task[]
): Task[] {
  const tasks = new Map<string, Task>();

  for (const task of localTasks) {
    tasks.set(task.id, task);
  }

  for (const remote of remoteTasks) {
    const local = tasks.get(remote.id);

    tasks.set(
      remote.id,
      local
        ? resolveTaskConflict(local, remote)
        : remote
    );
  }

  return Array.from(tasks.values());
}
