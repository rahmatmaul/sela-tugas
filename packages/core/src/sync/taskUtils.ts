import {
  CreateTaskInputSchema,
  UpdateTaskInputSchema,
  TaskSchema,
  LIMITS,
  type Task,
  type CreateTaskInput,
  type UpdateTaskInput
} from '@sela/contracts';

export function createTaskId(): string {
  return crypto.randomUUID();
}

export function buildTask(
  rawInput: CreateTaskInput,
  now: Date = new Date()
): Task {
  const input = CreateTaskInputSchema.parse(rawInput);

  const id = input.id ?? createTaskId();
  const nowIso = now.toISOString();

  const status =
    input.status ??
    (input.dueDate ? 'active' : 'inbox');

  const dueDate = input.dueDate ?? null;

  const dueTime = dueDate
    ? input.dueTime ?? LIMITS.DEFAULT_DUE_TIME
    : null;

  return TaskSchema.parse({
    id,

    title:
      input.title?.trim() ||
      LIMITS.DEFAULT_INBOX_TITLE,

    course: input.course,
    description: input.description,
    dueDate,
    dueTime,
    priority: input.priority,
    status,
    estimatedMinutes: input.estimatedMinutes,

    subtasks: input.subtasks.map(
      (subtask, index) => ({
        id: subtask.id ?? createTaskId(),
        taskId: id,
        title: subtask.title,
        estimatedMinutes: subtask.estimatedMinutes,
        done: subtask.done,
        position: subtask.position ?? index
      })
    ),

    attachments: [],
    snoozedUntil: null,
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null
  });
}

export function applyTaskUpdate(
  existing: Task,
  rawInput: UpdateTaskInput,
  now: Date = new Date()
): Task {
  const input = UpdateTaskInputSchema.parse(rawInput);

  if (
    existing.id !== input.id ||
    existing.deletedAt !== null
  ) {
    throw new Error('Tugas tidak ditemukan.');
  }

  if (existing.version !== input.version) {
    throw new Error(
      'Konflik versi tugas. Muat ulang data terbaru.'
    );
  }

  const dueDate =
    input.dueDate !== undefined
      ? input.dueDate
      : existing.dueDate;

  const dueTime =
    dueDate === null
      ? null
      : input.dueTime !== undefined
        ? input.dueTime
        : existing.dueTime ??
          LIMITS.DEFAULT_DUE_TIME;

  const subtasks =
    input.subtasks ?? existing.subtasks;

  if (
    subtasks.some(
      (subtask) => subtask.taskId !== existing.id
    )
  ) {
    throw new Error(
      'Subtask tidak sesuai dengan tugas.'
    );
  }

  return TaskSchema.parse({
    ...existing,

    title: input.title ?? existing.title,

    course: input.course ?? existing.course,

    description:
      input.description ?? existing.description,

    dueDate,
    dueTime,

    priority:
      input.priority ?? existing.priority,

    status:
      input.status ?? existing.status,

    estimatedMinutes:
      input.estimatedMinutes ??
      existing.estimatedMinutes,

    subtasks,

    snoozedUntil:
      input.snoozedUntil !== undefined
        ? input.snoozedUntil
        : existing.snoozedUntil,

    version: existing.version + 1,

    updatedAt: now.toISOString()
  });
}

export function softDeleteTask(
  task: Task,
  now: Date = new Date()
): Task {
  if (task.deletedAt !== null) {
    return task;
  }

  const nowIso = now.toISOString();

  return TaskSchema.parse({
    ...task,
    deletedAt: nowIso,
    updatedAt: nowIso,
    version: task.version + 1
  });
}

export function resolveTaskConflict(
  local: Task,
  remote: Task
): Task {
  if (local.id !== remote.id) {
    throw new Error(
      'Tidak dapat membandingkan tugas berbeda.'
    );
  }

  if (local.version > remote.version) {
    return local;
  }

  if (remote.version > local.version) {
    return remote;
  }

  const localTime = Date.parse(local.updatedAt);
  const remoteTime = Date.parse(remote.updatedAt);

  return localTime > remoteTime
    ? local
    : remote;
}