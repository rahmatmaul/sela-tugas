import { useEffect, useRef, useState } from 'react';
import { GlassSheet, ProgressBar, TouchButton } from '@sela/ui';
import { LIMITS, computeTaskProgress, type Subtask, type Task, type TaskPriority } from '@sela/contracts';
import { useAppServices } from '../providers/AppServicesContext';
import { toIsoDate } from '../lib/dates';
import { validateAttachment } from '../lib/attachments';
import { errorMessage } from '../lib/taskActions';
import { AttachmentList } from './AttachmentList';
import { IconCamera, IconPlus, IconTrash } from './icons';

export interface TaskDetailSheetProps {
  task: Task | null;
  onClose: () => void;
  onNotice?: (message: string) => void;
}

interface FormState {
  title: string;
  course: string;
  description: string;
  dueDate: string;
  dueTime: string;
  priority: TaskPriority;
}

function toForm(task: Task): FormState {
  return {
    title: task.title,
    course: task.course,
    description: task.description,
    dueDate: task.dueDate ?? '',
    dueTime: task.dueTime ?? '',
    priority: task.priority
  };
}

export function TaskDetailSheet({ task, onClose, onNotice }: TaskDetailSheetProps) {
  const services = useAppServices();
  const { sync, previews } = services;
  const [form, setForm] = useState<FormState | null>(task ? toForm(task) : null);
  const [newSub, setNewSub] = useState('');
  const [newSubMinutes, setNewSubMinutes] = useState(20);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'discard' | 'delete'>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taskId = task?.id ?? null;

  useEffect(() => {
    setForm(task ? toForm(task) : null);
    setError(null);
    setConfirm(null);
    setNewSub('');
    // Reset hanya saat tugas yang dibuka berganti, bukan saat versi berubah.
  }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task || !form) {
    return <GlassSheet open={false} title="Detail tugas" onClose={onClose}>{null}</GlassSheet>;
  }

  const original = toForm(task);
  const dirty = (Object.keys(original) as Array<keyof FormState>).some((k) => original[k] !== form[k]);
  const progress = computeTaskProgress(task);

  const run = async (fn: () => Promise<unknown>, notice?: string) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      if (notice) onNotice?.(notice);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const requestClose = () => {
    if (dirty) {
      setConfirm('discard');
      return;
    }
    onClose();
  };

  const saveForm = () =>
    run(async () => {
      if (!form.title.trim()) throw new Error('Nama tugas wajib diisi.');
      const hasDate = form.dueDate !== '';
      if (task.status !== 'inbox' && !hasDate) throw new Error('Tugas aktif wajib punya tanggal tenggat.');
      await sync.updateTask({
        id: task.id,
        version: task.version,
        title: form.title.trim(),
        course: form.course.trim(),
        description: form.description,
        priority: form.priority,
        dueDate: hasDate ? form.dueDate : null,
        dueTime: hasDate ? form.dueTime || LIMITS.DEFAULT_DUE_TIME : null,
        status: task.status === 'inbox' && hasDate ? 'active' : task.status
      });
    }, 'Perubahan tersimpan.');

  const toggleDone = () =>
    run(async () => {
      const done = task.status !== 'done';
      await sync.updateTask({
        id: task.id,
        version: task.version,
        status: done ? 'done' : 'active',
        dueDate: task.dueDate ?? toIsoDate(services.now())
      });
    }, task.status === 'done' ? 'Tugas diaktifkan lagi.' : 'Tugas ditandai selesai.');

  const addSubtask = () =>
    run(async () => {
      const title = newSub.trim();
      if (!title) throw new Error('Tulis nama sub-tugas.');
      const next: Subtask[] = [
        ...task.subtasks,
        {
          id: `${task.id}-sub-${Date.now().toString(36)}`,
          taskId: task.id,
          title,
          estimatedMinutes: newSubMinutes,
          done: false,
          position: task.subtasks.length
        }
      ];
      await sync.updateTask({ id: task.id, version: task.version, subtasks: next });
      setNewSub('');
    });

  const removeSubtask = (id: string) =>
    run(async () => {
      const next = task.subtasks.filter((s) => s.id !== id).map((s, i) => ({ ...s, position: i }));
      await sync.updateTask({ id: task.id, version: task.version, subtasks: next });
    });

  const addPhotos = (files: FileList | null) =>
    run(async () => {
      if (!files) return;
      let count = task.attachments.length;
      for (const file of Array.from(files)) {
        const problem = validateAttachment(count, file.size);
        if (problem) throw new Error(problem);
        const att = await sync.uploadAttachment(task.id, {
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          blob: file
        });
        previews.set(att.id, file);
        count += 1;
      }
      if (fileRef.current) fileRef.current.value = '';
    });

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm({ ...form, [key]: value });

  return (
    <GlassSheet open title="Detail tugas" onClose={requestClose}>
      <div className="detail">
        <label className="field">
          <span className="field-label">Nama tugas</span>
          <textarea
            className="input input--title"
            rows={2}
            maxLength={LIMITS.TITLE_MAX}
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
          />
          <span className="hint sela-tabular">{form.title.length}/{LIMITS.TITLE_MAX}</span>
        </label>
        <div className="grid-2">
          <label className="field">
            <span className="field-label">Mata kuliah</span>
            <input
              className="input"
              maxLength={LIMITS.COURSE_MAX}
              value={form.course}
              onChange={(e) => set('course', e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Prioritas</span>
            <select className="input" value={form.priority} onChange={(e) => set('priority', e.target.value as TaskPriority)}>
              <option value="high">Tinggi</option>
              <option value="medium">Sedang</option>
              <option value="low">Rendah</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">{task.status === 'inbox' ? 'Atur tenggat' : 'Tanggal tenggat'}</span>
            <input type="date" className="input sela-tabular" value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Jam tenggat</span>
            <input type="time" className="input sela-tabular" value={form.dueTime} onChange={(e) => set('dueTime', e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span className="field-label">Catatan</span>
          <textarea
            className="input"
            rows={3}
            maxLength={LIMITS.DESCRIPTION_MAX}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </label>

        <section className="detail-section" aria-labelledby="sub-heading">
          <h3 id="sub-heading" className="section-title">Checklist sub-tugas</h3>
          <ProgressBar value={progress} label="Progres sub-tugas" />
          <ul className="subtasks">
            {task.subtasks.map((s) => (
              <li key={s.id} className="subtask">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.done}
                    disabled={busy}
                    onChange={(e) => void run(() => sync.toggleSubtask(task.id, s.id, e.target.checked))}
                  />
                  <span className={s.done ? 'subtask-title is-done' : 'subtask-title'}>{s.title}</span>
                  <span className="subtask-min sela-tabular">{s.estimatedMinutes}m</span>
                </label>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Hapus sub-tugas ${s.title}`}
                  onClick={() => void removeSubtask(s.id)}
                >
                  <IconTrash />
                </button>
              </li>
            ))}
          </ul>
          {task.subtasks.length === 0 && <p className="hint">Pecah jadi langkah 15–30 menit agar mudah dicicil.</p>}
          <div className="subtask-add">
            <input
              className="input"
              placeholder="Sub-tugas baru"
              aria-label="Sub-tugas baru"
              maxLength={LIMITS.TITLE_MAX}
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void addSubtask();
                }
              }}
            />
            <select
              className="input input--narrow sela-tabular"
              aria-label="Estimasi menit"
              value={newSubMinutes}
              onChange={(e) => setNewSubMinutes(Number(e.target.value))}
            >
              {[15, 20, 25, 30, 45].map((m) => (
                <option key={m} value={m}>
                  {m}m
                </option>
              ))}
            </select>
            <TouchButton variant="glass" onClick={() => void addSubtask()} aria-label="Tambah sub-tugas">
              <IconPlus />
            </TouchButton>
          </div>
        </section>

        <section className="detail-section" aria-labelledby="att-heading">
          <h3 id="att-heading" className="section-title">
            Lampiran <span className="sela-tabular">{task.attachments.length}/{LIMITS.MAX_ATTACHMENTS}</span>
          </h3>
          {task.attachments.length > 0 && (
            <AttachmentList
              items={task.attachments.map((a) => ({
                id: a.id,
                name: a.name,
                mimeType: a.mimeType,
                sizeBytes: a.sizeBytes,
                url: a.publicUrl ?? previews.get(a.id)
              }))}
              onRemove={(id) =>
                void run(async () => {
                  await sync.removeAttachment(task.id, id);
                  previews.remove(id);
                })
              }
            />
          )}
          <TouchButton
            variant="glass"
            disabled={task.attachments.length >= LIMITS.MAX_ATTACHMENTS}
            onClick={() => fileRef.current?.click()}
          >
            <IconCamera /> Tambah foto
          </TouchButton>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            data-testid="detail-file"
            onChange={(e) => void addPhotos(e.target.files)}
          />
        </section>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {confirm ? (
          <div className="sheet-footer confirm" role="alertdialog" aria-label="Konfirmasi">
            <p className="confirm-text">
              {confirm === 'delete' ? 'Hapus tugas ini secara permanen?' : 'Perubahan belum tersimpan. Buang perubahan?'}
            </p>
            <div className="footer-actions">
              <TouchButton variant="glass" onClick={() => setConfirm(null)}>
                Batal
              </TouchButton>
              <TouchButton
                variant="danger"
                onClick={() => {
                  if (confirm === 'delete') {
                    void run(() => sync.deleteTask(task.id), 'Tugas dihapus.').then(onClose);
                  } else {
                    onClose();
                  }
                }}
              >
                {confirm === 'delete' ? 'Hapus tugas' : 'Buang perubahan'}
              </TouchButton>
            </div>
          </div>
        ) : (
          <div className="sheet-footer">
            <div className="footer-actions footer-actions--wrap">
              <TouchButton variant="danger" onClick={() => setConfirm('delete')} aria-label="Hapus tugas">
                <IconTrash />
              </TouchButton>
              <TouchButton variant="glass" disabled={busy} onClick={() => void toggleDone()}>
                {task.status === 'done' ? 'Aktifkan lagi' : 'Tandai selesai'}
              </TouchButton>
              <TouchButton variant="primary" disabled={busy || !dirty} onClick={() => void saveForm()}>
                Simpan perubahan
              </TouchButton>
            </div>
          </div>
        )}
      </div>
    </GlassSheet>
  );
}
