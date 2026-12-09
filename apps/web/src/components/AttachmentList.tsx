import { formatBytes, formatClock } from '../lib/dates';
import { IconFile, IconMic, IconTrash } from './icons';

export interface AttachmentListItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url?: string | undefined;
  durationSeconds?: number | undefined;
}

export interface AttachmentListProps {
  items: AttachmentListItem[];
  onRemove?: (id: string) => void;
  compact?: boolean;
}

/** Pratinjau foto/VN berdampingan + tombol hapus 44×44 px. */
export function AttachmentList({ items, onRemove, compact = false }: AttachmentListProps) {
  return (
    <ul className={`attachments${compact ? ' attachments--compact' : ''}`} aria-label="Lampiran">
      {items.map((item) => {
        const isImage = item.mimeType.startsWith('image/');
        const isAudio = item.mimeType.startsWith('audio/');
        return (
          <li key={item.id} className="attachment">
            <div className="attachment-preview">
              {isImage && item.url ? (
                <img src={item.url} alt={`Pratinjau ${item.name}`} loading="lazy" />
              ) : isAudio ? (
                <span className="attachment-icon">
                  <IconMic />
                </span>
              ) : (
                <span className="attachment-icon">
                  <IconFile />
                </span>
              )}
            </div>
            <div className="attachment-meta">
              <span className="attachment-name" title={item.name}>
                {item.name}
              </span>
              <span className="attachment-size sela-tabular">
                {formatBytes(item.sizeBytes)}
                {item.durationSeconds ? ` · ${formatClock(item.durationSeconds)}` : ''}
              </span>
              {isAudio && item.url && (
                <audio className="attachment-audio" controls preload="metadata" src={item.url}>
                  Browser tidak mendukung pemutar audio.
                </audio>
              )}
            </div>
            {onRemove && (
              <button
                type="button"
                className="icon-btn"
                aria-label={`Hapus lampiran ${item.name}`}
                onClick={() => onRemove(item.id)}
              >
                <IconTrash />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
