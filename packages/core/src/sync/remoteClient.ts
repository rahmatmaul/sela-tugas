import {
  createClient,
  type SupabaseClient
} from '@supabase/supabase-js';

import {
  TaskSchema,
  UserSettingsSchema,
  DEFAULT_USER_SETTINGS,
  type Task,
  type UserSettings
} from '@sela/contracts';

export interface RemoteClientConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

const cachedClients = new Map<string, SupabaseClient>();

export function createRemoteClient(
  config: RemoteClientConfig
): SupabaseClient {
  const cacheKey = `${config.supabaseUrl.trim()}::${config.supabaseAnonKey.trim()}`;
  const existing = cachedClients.get(cacheKey);
  if (existing) {
    return existing;
  }

  const client = createClient(
    config.supabaseUrl,
    config.supabaseAnonKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );
  cachedClients.set(cacheKey, client);
  return client;
}

export async function getRemoteUserId(
  client: SupabaseClient
): Promise<string | null> {
  const { data, error } =
    await client.auth.getSession();

  if (error) throw error;

  return data.session?.user.id ?? null;
}

export async function listRemoteTasks(
  client: SupabaseClient,
  userId: string
): Promise<Task[]> {
  const { data, error } = await client
    .from('tasks')
    .select('*, subtasks(*), attachments(*)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((row) =>
    TaskSchema.parse({
      id: row.id,
      title: row.title,
      course: row.course,
      description: row.description,
      dueDate: row.due_date,
      dueTime: row.due_time?.slice(0, 5) ?? null,
      priority: row.priority,
      status: row.status,
      estimatedMinutes: row.estimated_minutes,

      subtasks: (row.subtasks ?? [])
        .filter(
          (subtask: { deleted_at: string | null }) =>
            subtask.deleted_at === null
        )
        .map((subtask: {
          id: string;
          task_id: string;
          title: string;
          estimated_minutes: number;
          done: boolean;
          position: number;
        }) => ({
          id: subtask.id,
          taskId: subtask.task_id,
          title: subtask.title,
          estimatedMinutes: subtask.estimated_minutes,
          done: subtask.done,
          position: subtask.position
        }))
        .sort(
          (a: { position: number },
           b: { position: number }) =>
            a.position - b.position
        ),

      attachments: (row.attachments ?? [])
        .filter(
          (attachment: { deleted_at: string | null }) =>
            attachment.deleted_at === null
        )
        .map((attachment: {
          id: string;
          task_id: string;
          name: string;
          mime_type: string;
          size_bytes: number;
          storage_path: string;
        }) => ({
          id: attachment.id,
          taskId: attachment.task_id,
          name: attachment.name,
          mimeType: attachment.mime_type,
          sizeBytes: attachment.size_bytes,
          storagePath: attachment.storage_path
        })),

      snoozedUntil: row.snoozed_until
        ? new Date(row.snoozed_until).toISOString()
        : null,

      version: row.version,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),

      deletedAt: row.deleted_at
        ? new Date(row.deleted_at).toISOString()
        : null
    })
  );
}

export async function getRemoteSettings(
  client: SupabaseClient,
  userId: string
): Promise<UserSettings> {
  const { data, error } = await client
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    return { ...DEFAULT_USER_SETTINGS };
  }

  return UserSettingsSchema.parse({
    reminderEnabled: data.reminder_enabled,
    reminderHour: data.reminder_hour,
    reminderMinute: data.reminder_minute,
    beforeDueHours: data.before_due_hours,
    theme: data.theme,
    notchTrigger: data.notch_trigger,
    notchMonitor: data.notch_monitor
  });
}
export async function insertRemoteTaskRow(
  client: SupabaseClient,
  userId: string,
  task: Task
): Promise<void> {
  const { error } = await client.from('tasks').insert({
    id: task.id,
    user_id: userId,
    title: task.title,
    course: task.course,
    description: task.description,
    due_date: task.dueDate,
    due_time: task.dueTime,
    priority: task.priority,
    status: task.status,
    estimated_minutes: task.estimatedMinutes,
    snoozed_until: task.snoozedUntil,
    version: task.version,
    created_at: task.createdAt,
    updated_at: task.updatedAt,
    deleted_at: task.deletedAt
  });
  if (error) throw error;
}

export async function updateRemoteTaskRow(
  client: SupabaseClient,
  userId: string,
  task: Task,
  expectedVersion: number
): Promise<boolean> {
  if (task.version !== expectedVersion + 1) {
    throw new Error('Versi tugas tidak sesuai.');
  }
  const { data, error } = await client.from('tasks').update({
    title: task.title,
    course: task.course,
    description: task.description,
    due_date: task.dueDate,
    due_time: task.dueTime,
    priority: task.priority,
    status: task.status,
    estimated_minutes: task.estimatedMinutes,
    snoozed_until: task.snoozedUntil,
    version: task.version,
    updated_at: task.updatedAt,
    deleted_at: task.deletedAt
  }).eq('id', task.id).eq('user_id', userId)
    .eq('version', expectedVersion).select('id').maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function saveRemoteSubtasks(client: SupabaseClient, userId: string, task: Task): Promise<void> {
  const { data, error } = await client.from('subtasks').select('id,version,deleted_at').eq('user_id', userId).eq('task_id', task.id);
  if (error) throw error;
  const rows = data ?? [];
  const now = new Date().toISOString();
  for (const sub of task.subtasks) {
    const old = rows.find(row => row.id === sub.id);
    const fields = { title: sub.title, estimated_minutes: sub.estimatedMinutes, done: sub.done, position: sub.position, updated_at: now, deleted_at: null };
    if (old) {
      const result = await client.from('subtasks').update({...fields, version: old.version + 1}).eq('id', sub.id).eq('user_id', userId).eq('task_id', task.id).eq('version', old.version).select('id').maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw new Error('Konflik versi subtask.');
    } else {
      const result = await client.from('subtasks').insert({...fields, id: sub.id, task_id: task.id, user_id: userId});
      if (result.error) throw result.error;
    }
  }
  for (const old of rows) {
    if (old.deleted_at || task.subtasks.some(sub => sub.id === old.id)) continue;
    const result = await client.from('subtasks').update({deleted_at: now, updated_at: now, version: old.version + 1}).eq('id', old.id).eq('user_id', userId).eq('task_id', task.id).eq('version', old.version).select('id').maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('Konflik versi subtask.');
  }
}

export async function saveRemoteSettings(client: SupabaseClient, userId: string, settings: UserSettings): Promise<void> {
  const value = UserSettingsSchema.parse(settings);
  const {data, error} = await client.from('user_settings').select('version').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  const fields = { reminder_enabled: value.reminderEnabled, reminder_hour: value.reminderHour, reminder_minute: value.reminderMinute, before_due_hours: value.beforeDueHours, theme: value.theme, notch_trigger: value.notchTrigger, notch_monitor: value.notchMonitor, updated_at: new Date().toISOString(), deleted_at: null };
  if (data) {
    const result = await client.from('user_settings').update({...fields, version: data.version + 1}).eq('user_id', userId).eq('version', data.version).select('user_id').maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('Konflik versi pengaturan.');
  } else {
    const result = await client.from('user_settings').insert({...fields, user_id: userId});
    if (result.error) throw result.error;
  }
}

export async function uploadRemoteAttachment(
  client: SupabaseClient,
  userId: string,
  attachment: import('../db/localDb').LocalAttachmentRecord
): Promise<import('@sela/contracts').Attachment> {
  if (attachment.sizeBytes < 1 || attachment.sizeBytes > 6291456 ||
      attachment.sizeBytes !== (attachment.blob instanceof Blob ? attachment.blob.size : attachment.blob.byteLength)) {
    throw new Error('Ukuran lampiran tidak valid.');
  }
  const path = `${userId}/${encodeURIComponent(attachment.taskId)}/${encodeURIComponent(attachment.id)}`;
  const body = attachment.blob instanceof Blob ? attachment.blob : new Blob([new Uint8Array(attachment.blob)], { type: attachment.mimeType });
  const { error: uploadError } = await client.storage.from('task-attachments').upload(path, body, {
    contentType: attachment.mimeType,
    upsert: true
  });
  if (uploadError) throw uploadError;
  const { error } = await client.from('attachments').upsert({
    id: attachment.id,
    task_id: attachment.taskId,
    user_id: userId,
    name: attachment.name,
    mime_type: attachment.mimeType,
    size_bytes: attachment.sizeBytes,
    storage_path: path
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
  return { id: attachment.id, taskId: attachment.taskId, name: attachment.name,
    mimeType: attachment.mimeType, sizeBytes: attachment.sizeBytes, storagePath: path };
}

export async function removeRemoteAttachment(
  client: SupabaseClient, userId: string, taskId: string, attachmentId: string
): Promise<void> {
  const { data, error } = await client.from('attachments').select('storage_path, version, deleted_at')
    .eq('id', attachmentId).eq('task_id', taskId).eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data) return;
  if (!data.deleted_at) {
    const now = new Date().toISOString();
    const { data: updated, error: updateError } = await client.from('attachments')
      .update({ deleted_at: now, updated_at: now, version: data.version + 1 })
      .eq('id', attachmentId).eq('user_id', userId).eq('version', data.version).select('id').maybeSingle();
    if (updateError) throw updateError;
    if (!updated) throw new Error('Konflik versi lampiran.');
  }
  const { error: storageError } = await client.storage.from('task-attachments').remove([data.storage_path]);
  if (storageError) throw storageError;
}
