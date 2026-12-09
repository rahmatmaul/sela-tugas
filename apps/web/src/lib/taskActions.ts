import type { AppServices } from '../providers/AppServicesContext';
import type { CreateTaskInput, Task } from '@sela/contracts';
import type { DraftAttachment } from './attachments';

/** Buat tugas lalu unggah lampiran draf (foto/VN) satu per satu via SyncAdapter. */
export async function createTaskWithAttachments(
  services: Pick<AppServices, 'sync' | 'previews'>,
  input: CreateTaskInput,
  drafts: DraftAttachment[]
): Promise<Task> {
  const task = await services.sync.createTask(input);
  for (const draft of drafts) {
    const att = await services.sync.uploadAttachment(task.id, {
      name: draft.name,
      mimeType: draft.mimeType,
      sizeBytes: draft.sizeBytes,
      blob: draft.blob
    });
    services.previews.set(att.id, draft.blob);
  }
  return task;
}

export function errorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'issues' in err) {
    const issues = (err as { issues: Array<{ message: string }> }).issues;
    if (issues[0]?.message) return issues[0].message;
  }
  if (err instanceof Error) return err.message;
  return 'Terjadi kesalahan. Coba lagi.';
}
