import { LIMITS } from '@sela/contracts';

export interface DraftAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  kind: 'image' | 'audio' | 'file';
  durationSeconds?: number;
}

export function attachmentKind(mimeType: string): DraftAttachment['kind'] {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'file';
}

/** Validasi batas kontrak: maks 4 lampiran per tugas, <= 6 MiB per file. */
export function validateAttachment(existingCount: number, sizeBytes: number): string | null {
  if (existingCount >= LIMITS.MAX_ATTACHMENTS) {
    return `Maksimal ${LIMITS.MAX_ATTACHMENTS} lampiran per tugas.`;
  }
  if (sizeBytes <= 0) return 'File kosong tidak bisa dilampirkan.';
  if (sizeBytes > LIMITS.MAX_ATTACHMENT_BYTES) {
    return 'Ukuran file melebihi batas 6 MiB.';
  }
  return null;
}

let draftSeq = 0;
export function nextDraftId(): string {
  draftSeq += 1;
  return `draft-${Date.now().toString(36)}-${draftSeq}`;
}
