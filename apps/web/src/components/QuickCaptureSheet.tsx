import { useCallback, useRef, useState } from 'react';
import { GlassSheet, TouchButton } from '@sela/ui';
import { LIMITS, type TaskPriority } from '@sela/contracts';
import { summarizeTaskMaterial, type SummarizedSubtask } from '@sela/core';
import { useAppServices } from '../providers/AppServicesContext';
import { parseQuickInput } from '../lib/quickParse';
import { relativeDueLabel, toIsoDate } from '../lib/dates';
import {
  attachmentKind,
  nextDraftId,
  validateAttachment,
  type DraftAttachment
} from '../lib/attachments';
import { readDocumentText } from '../lib/documentReader';
import { createTaskWithAttachments, errorMessage } from '../lib/taskActions';
import { useDictation, useVoiceRecorder, type RecorderStatus } from '../hooks/useMediaCapture';
import { AttachmentList } from './AttachmentList';
import { IconCamera, IconDictate, IconFile, IconMic, IconSparkle, IconStop } from './icons';
import { formatClock } from '../lib/dates';

export interface QuickCaptureSheetProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (message: string) => void;
  initialText?: string;
}

const PRIORITY_LABEL = { high: 'Tinggi', medium: 'Sedang', low: 'Rendah' } as const;

function recorderLabel(status: RecorderStatus, elapsed: number): string {
  switch (status) {
    case 'requesting':
      return 'Meminta izin mikrofon…';
    case 'recording':
      return `Merekam ${formatClock(elapsed)} / ${formatClock(LIMITS.MAX_VN_SECONDS)}`;
    case 'processing':
      return 'Memproses rekaman…';
    case 'ready':
      return 'VN tersimpan di draf.';
    default:
      return '';
  }
}

export function QuickCaptureSheet({ open, onClose, onSaved, initialText = '' }: QuickCaptureSheetProps) {
  const services = useAppServices();
  const [text, setText] = useState(initialText);
  const [rawMaterial, setRawMaterial] = useState('');
  const [summaryCourse, setSummaryCourse] = useState('');
  const [summaryDescription, setSummaryDescription] = useState('');
  const [summaryPriority, setSummaryPriority] = useState<TaskPriority | null>(null);
  const [summaryMinutes, setSummaryMinutes] = useState<number | null>(null);
  const [summarySubtasks, setSummarySubtasks] = useState<SummarizedSubtask[]>([]);
  const [summaryNotice, setSummaryNotice] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [dateOverride, setDateOverride] = useState('');
  const [timeOverride, setTimeOverride] = useState('');
  const [drafts, setDrafts] = useState<DraftAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const previewUrls = useRef(new Map<string, string>());

  const now = services.now();
  const parsed = parseQuickInput(text, now);
  const effectiveTitle = parsed.title;
  const effectiveCourse = parsed.course || summaryCourse;
  const effectivePriority = summaryPriority ?? parsed.priority;
  const effectiveMinutes = summaryMinutes ?? parsed.estimatedMinutes;
  const effectiveDate = dateOverride || parsed.dueDate || '';
  const effectiveTime = timeOverride || (effectiveDate ? (parsed.dueTime ?? LIMITS.DEFAULT_DUE_TIME) : '');
  const dirty =
    text.trim().length > 0 ||
    rawMaterial.trim().length > 0 ||
    summaryDescription.trim().length > 0 ||
    drafts.length > 0 ||
    dateOverride !== '' ||
    timeOverride !== '';

  const draftsRef = useRef<DraftAttachment[]>([]);
  draftsRef.current = drafts;

  const addDraft = useCallback((draft: Omit<DraftAttachment, 'id' | 'kind'>) => {
    const current = draftsRef.current;
    const problem = validateAttachment(current.length, draft.sizeBytes);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    const full: DraftAttachment = { ...draft, id: nextDraftId(), kind: attachmentKind(draft.mimeType) };
    if (typeof URL.createObjectURL === 'function') {
      previewUrls.current.set(full.id, URL.createObjectURL(draft.blob));
    }
    const next = [...current, full];
    draftsRef.current = next;
    setDrafts(next);
  }, []);

  const recorder = useVoiceRecorder((clip) => {
    const ext = clip.mimeType.includes('ogg') ? 'ogg' : clip.mimeType.includes('mp4') ? 'm4a' : 'webm';
    addDraft({
      name: `vn-${toIsoDate(services.now())}-${Date.now().toString(36)}.${ext}`,
      mimeType: clip.mimeType,
      sizeBytes: clip.blob.size,
      blob: clip.blob,
      durationSeconds: clip.durationSeconds
    });
  });

  const dictation = useDictation(
    useCallback((spoken: string) => setText((prev) => (prev ? `${prev} ${spoken}` : spoken)), [])
  );

  const reset = useCallback(() => {
    setText('');
    setRawMaterial('');
    setSummaryCourse('');
    setSummaryDescription('');
    setSummaryPriority(null);
    setSummaryMinutes(null);
    setSummarySubtasks([]);
    setSummaryNotice(null);
    setDateOverride('');
    setTimeOverride('');
    for (const url of previewUrls.current.values()) URL.revokeObjectURL?.(url);
    previewUrls.current.clear();
    setDrafts([]);
    setError(null);
    setConfirmDiscard(false);
    recorder.reset();
  }, [recorder]);

  const applyAutoSummary = useCallback(
    (sourceText: string, sourceName?: string) => {
      const candidate = sourceText.trim();
      if (!candidate) {
        setError('Tempel chat WA/catatan tugas atau lampirkan file PDF/Word/TXT terlebih dahulu.');
        return;
      }
      setError(null);
      const summary = summarizeTaskMaterial(candidate, { now: services.now(), sourceName });
      setText(summary.title);
      setSummaryCourse(summary.course);
      setSummaryDescription(summary.description);
      setSummaryPriority(summary.priority);
      setSummaryMinutes(summary.estimatedMinutes);
      setSummarySubtasks(summary.subtasks);
      if (summary.dueDate) setDateOverride(summary.dueDate);
      if (summary.dueTime) setTimeOverride(summary.dueTime);
      setSummaryNotice(
        summary.subtasks.length > 0
          ? `Dirapikan otomatis: 1 ringkasan jelas + ${summary.subtasks.length} langkah sub-tugas.`
          : 'Dirapikan otomatis menjadi judul dan ringkasan inti yang jelas.'
      );
    },
    [services]
  );

  const requestClose = useCallback(() => {
    if (recorder.status === 'recording') recorder.stop();
    if (dirty && !saving) {
      setConfirmDiscard(true);
      return;
    }
    reset();
    onClose();
  }, [dirty, saving, onClose, reset, recorder]);

  const discard = () => {
    reset();
    onClose();
  };

  const save = async (mode: 'inbox' | 'task') => {
    setError(null);
    if (mode === 'task') {
      if (!parsed.title) {
        setError('Tulis nama tugas dulu.');
        return;
      }
      if (!effectiveDate) {
        setError('Isi tanggal tenggat, atau tulis "besok" / "Jumat" di kalimat.');
        return;
      }
    }
    setSaving(true);
    try {
      const task = await createTaskWithAttachments(
        services,
        {
          title: effectiveTitle,
          course: effectiveCourse,
          description: summaryDescription || rawMaterial.trim().slice(0, LIMITS.DESCRIPTION_MAX),
          priority: effectivePriority,
          status: mode === 'inbox' ? 'inbox' : 'active',
          dueDate: effectiveDate || null,
          dueTime: effectiveDate ? effectiveTime : null,
          estimatedMinutes: effectiveMinutes,
          subtasks: summarySubtasks
        },
        drafts
      );
      reset();
      onSaved?.(mode === 'inbox' ? `"${task.title}" masuk Inbox.` : `"${task.title}" tersimpan.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const onPickFiles = async (files: FileList | null) => {
    if (!files) return;
    setSummarizing(true);
    try {
      for (const file of Array.from(files)) {
        addDraft({ name: file.name, mimeType: file.type || 'application/octet-stream', sizeBytes: file.size, blob: file });
        const extracted = await readDocumentText(file);
        if (extracted.supported && extracted.text) {
          const combined = rawMaterial.trim() ? `${rawMaterial.trim()}\n\n${extracted.text}` : extracted.text;
          setRawMaterial(combined.slice(0, LIMITS.DESCRIPTION_MAX));
          applyAutoSummary(combined, file.name);
        } else if (extracted.notice) {
          setSummaryNotice(extracted.notice);
        }
      }
    } finally {
      setSummarizing(false);
      if (fileRef.current) fileRef.current.value = '';
      if (docRef.current) docRef.current.value = '';
    }
  };

  const recording = recorder.status === 'recording' || recorder.status === 'requesting';
  const full = drafts.length >= LIMITS.MAX_ATTACHMENTS;
  const statusText =
    recorder.error ?? dictation.error ?? summaryNotice ?? recorderLabel(recorder.status, recorder.elapsed);

  return (
    <GlassSheet open={open} title="Tangkap cepat" onClose={requestClose}>
      <form
        className="capture"
        onSubmit={(e) => {
          e.preventDefault();
          void save(effectiveDate ? 'task' : 'inbox');
        }}
      >
        <label className="field">
          <span className="field-label">Tulis 1 baris</span>
          <input
            className="input input--lg"
            value={text}
            maxLength={LIMITS.TITLE_MAX + 60}
            autoFocus
            enterKeyHint="done"
            placeholder="Makalah IMK besok 23:59 #IMK !tinggi"
            aria-describedby="capture-hint"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <p id="capture-hint" className="hint">
          <code>#matkul</code> untuk mata kuliah, <code>!tinggi</code> untuk prioritas, "besok 23:59" untuk tenggat.
        </p>

        {(text.trim() || summaryCourse) && (
          <ul className="chips" aria-label="Hasil baca cepat">
            <li className="chip">{effectiveTitle || LIMITS.DEFAULT_INBOX_TITLE}</li>
            {effectiveCourse && <li className="chip">#{effectiveCourse}</li>}
            <li className="chip">Prioritas {PRIORITY_LABEL[effectivePriority]}</li>
            <li className="chip sela-tabular">~{effectiveMinutes}m</li>
            <li className="chip sela-tabular">
              {relativeDueLabel(effectiveDate || null, effectiveTime || null, toIsoDate(now))}
            </li>
          </ul>
        )}

        <div className="summary-box">
          <label className="field">
            <span className="field-label">Bahan mentah / tempel chat WA (opsional — bisa dirapikan otomatis)</span>
            <textarea
              className="input summary-textarea"
              rows={3}
              value={rawMaterial}
              maxLength={LIMITS.DESCRIPTION_MAX}
              placeholder="Tempel pengumuman tugas dari WA dosen, catatan kuliah acak, atau lampirkan file Word (.docx) / PDF..."
              onChange={(e) => setRawMaterial(e.target.value)}
            />
          </label>
          <div className="summary-actions">
            <TouchButton
              variant="glass"
              disabled={summarizing || (!rawMaterial.trim() && !text.trim())}
              onClick={() => applyAutoSummary(rawMaterial.trim() || text.trim())}
            >
              <IconSparkle /> {summarizing ? 'Membaca dokumen…' : 'Rapikan & Ringkas Otomatis'}
            </TouchButton>
          </div>

          {(summaryDescription || summarySubtasks.length > 0) && (
            <div className="summary-preview" data-testid="auto-summary-preview">
              <div className="summary-preview-head">
                <strong>Hasil Ringkasan Otomatis</strong>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setSummaryDescription('');
                    setSummarySubtasks([]);
                    setSummaryCourse('');
                    setSummaryPriority(null);
                    setSummaryMinutes(null);
                    setSummaryNotice(null);
                  }}
                >
                  Reset
                </button>
              </div>
              {summaryDescription && <pre className="summary-text">{summaryDescription}</pre>}
              {summarySubtasks.length > 0 && (
                <ul className="summary-subtasks" aria-label="Langkah sub-tugas hasil ringkasan">
                  {summarySubtasks.map((st, idx) => (
                    <li key={`${st.title}-${idx}`}>
                      <span>{st.title}</span>
                      <span className="sela-tabular">{st.estimatedMinutes}m</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="capture-when">
          <label className="field">
            <span className="field-label">Tanggal (opsional)</span>
            <input
              type="date"
              className="input sela-tabular"
              value={effectiveDate}
              onChange={(e) => setDateOverride(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Jam tenggat</span>
            <input
              type="time"
              className="input sela-tabular"
              value={effectiveTime}
              onChange={(e) => setTimeOverride(e.target.value)}
            />
          </label>
        </div>

        <div className="capture-tools" role="group" aria-label="Lampiran cepat">
          <TouchButton variant="glass" onClick={() => fileRef.current?.click()} disabled={full}>
            <IconCamera /> Lampirkan Foto
          </TouchButton>
          <TouchButton variant="glass" onClick={() => docRef.current?.click()} disabled={full || summarizing}>
            <IconFile /> PDF / Word / TXT
          </TouchButton>
          {recording ? (
            <TouchButton variant="danger" onClick={recorder.stop}>
              <IconStop /> Stop VN
            </TouchButton>
          ) : (
            <TouchButton variant="glass" onClick={() => void recorder.start()} disabled={full}>
              <IconMic /> Rekam VN
            </TouchButton>
          )}
          <TouchButton
            variant="glass"
            aria-pressed={dictation.listening}
            onClick={dictation.listening ? dictation.stop : dictation.start}
          >
            <IconDictate /> {dictation.listening ? 'Berhenti dikte' : 'Dikte'}
          </TouchButton>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            hidden
            data-testid="capture-file"
            onChange={(e) => void onPickFiles(e.target.files)}
          />
          <input
            ref={docRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            multiple
            hidden
            data-testid="capture-doc"
            onChange={(e) => void onPickFiles(e.target.files)}
          />
        </div>
        <p className="status-line" role="status" aria-live="polite" data-recorder={recorder.status}>
          {statusText}
        </p>

        {drafts.length > 0 && (
          <AttachmentList
            items={drafts.map((d) => ({
              id: d.id,
              name: d.name,
              mimeType: d.mimeType,
              sizeBytes: d.sizeBytes,
              url: previewUrls.current.get(d.id),
              durationSeconds: d.durationSeconds
            }))}
            onRemove={(id) => {
              const url = previewUrls.current.get(id);
              if (url) URL.revokeObjectURL?.(url);
              previewUrls.current.delete(id);
              setDrafts((prev) => prev.filter((d) => d.id !== id));
            }}
          />
        )}
        <p className="hint sela-tabular">
          Lampiran {drafts.length}/{LIMITS.MAX_ATTACHMENTS} · maks 6 MiB per file · VN maks 60 detik
        </p>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {confirmDiscard ? (
          <div className="sheet-footer confirm" role="alertdialog" aria-label="Konfirmasi buang draf">
            <p className="confirm-text">Draf belum tersimpan. Buang draf ini?</p>
            <div className="footer-actions">
              <TouchButton variant="glass" onClick={() => setConfirmDiscard(false)}>
                Lanjut menulis
              </TouchButton>
              <TouchButton variant="danger" onClick={discard}>
                Buang draf
              </TouchButton>
            </div>
          </div>
        ) : (
          <div className="sheet-footer">
            <div className="footer-actions">
              <TouchButton variant="glass" disabled={saving} onClick={() => void save('inbox')}>
                Simpan ke Inbox
              </TouchButton>
              <TouchButton variant="primary" disabled={saving} onClick={() => void save('task')}>
                Simpan Tugas
              </TouchButton>
            </div>
          </div>
        )}
      </form>
    </GlassSheet>
  );
}
