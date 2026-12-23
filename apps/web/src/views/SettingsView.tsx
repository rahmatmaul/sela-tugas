import { useRef, useState } from 'react';
import { GlassCard, TouchButton } from '@sela/ui';
import type { AlarmTone, Task, ThemeMode, UserSettings } from '@sela/contracts';
import { exportBackupJson, exportTasksToIcs, parseBackupJson } from '@sela/export';
import { useAppServices } from '../providers/AppServicesContext';
import { applyTheme } from '../lib/theme';
import { errorMessage } from '../lib/taskActions';
import { AuthPanel } from './AuthPanel';

export interface SettingsViewProps {
  tasks?: Task[];
  settings: UserSettings | null;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<UserSettings>;
  onNotice: (message: string) => void;
  initialPairPayload?: string | null;
  onPairHandled?: () => void;
}

const TONES: Array<{ id: AlarmTone; label: string; desc: string; freq: number }> = [
  { id: 'gentle', label: 'Halus', desc: 'Saat progres sudah >= 75%', freq: 523.25 },
  { id: 'medium', label: 'Sedang', desc: 'Pengingat H-2 / H-1', freq: 659.25 },
  { id: 'urgent', label: 'Mendesak', desc: 'Jelang tenggat & belum dicicil', freq: 880 }
];

const THEMES: Array<{ id: ThemeMode; label: string }> = [
  { id: 'system', label: 'Sistem' },
  { id: 'light', label: 'Terang' },
  { id: 'dark', label: 'Gelap' }
];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function playWebBeep(freq: number): void {
  if (typeof window === 'undefined') return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    /* abaikan jika browser memblokir autoplay */
  }
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Pengaturan Pengingat Adaptif, Tema, Ekspor .ics/Backup & Autentikasi (Issue #14, #19). */
export function SettingsView({
  tasks = [],
  settings,
  onUpdateSettings,
  onNotice,
  initialPairPayload = null,
  onPairHandled
}: SettingsViewProps) {
  const { sync, alarmBridge, now } = useAppServices();
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<AlarmTone | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  if (!settings) {
    return (
      <section className="view" aria-labelledby="settings-title">
        <header className="view-head">
          <h1 id="settings-title" className="view-title">
            Setelan
          </h1>
          <p className="view-sub">Memuat pengaturan…</p>
        </header>
      </section>
    );
  }

  const timeValue = `${pad(settings.reminderHour)}:${pad(settings.reminderMinute)}`;

  const save = async (patch: Partial<UserSettings>, notice?: string) => {
    setError(null);
    try {
      const next = await onUpdateSettings(patch);
      if (patch.theme) applyTheme(next.theme);
      if (notice) onNotice(notice);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const previewTone = async (tone: AlarmTone, freq: number) => {
    setPreviewing(tone);
    setError(null);
    try {
      await alarmBridge.previewTone(tone);
      playWebBeep(freq);
      const item = TONES.find((t) => t.id === tone);
      onNotice(`Memutar pratinjau nada ${item?.label ?? tone}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPreviewing(null);
    }
  };

  return (
    <section className="view" aria-labelledby="settings-title">
      <header className="view-head">
        <h1 id="settings-title" className="view-title">
          Setelan
        </h1>
        <p className="view-sub">Atur pengingat adaptif, tampilan Liquid Glass, dan akun sinkronisasi.</p>
      </header>

      <div className="settings-grid">
        <GlassCard variant="elevated" className="settings-card" aria-labelledby="alarm-heading">
          <h2 id="alarm-heading" className="section-title">
            Pengingat adaptif
          </h2>

          <label className="switch-row">
            <span>
              <strong>Aktifkan pengingat</strong>
              <span className="hint block">Nada menyesuaikan progres sub-tugas (progres &gt;= 75% lebih halus).</span>
            </span>
            <input
              type="checkbox"
              className="switch-input"
              checked={settings.reminderEnabled}
              onChange={(e) =>
                void save(
                  { reminderEnabled: e.target.checked },
                  e.target.checked ? 'Pengingat diaktifkan.' : 'Pengingat dimatikan.'
                )
              }
            />
          </label>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">Jam pengingat harian</span>
              <input
                type="time"
                className="input sela-tabular"
                aria-label="Jam pengingat harian"
                value={timeValue}
                disabled={!settings.reminderEnabled}
                onChange={(e) => {
                  const [hStr, mStr] = e.target.value.split(':');
                  const h = Number(hStr);
                  const m = Number(mStr);
                  if (Number.isInteger(h) && Number.isInteger(m)) {
                    void save(
                      { reminderHour: h, reminderMinute: m },
                      `Jam pengingat diatur ke ${pad(h)}:${pad(m)}.`
                    );
                  }
                }}
              />
            </label>

            <label className="field">
              <span className="field-label">Jelang tenggat (jam sebelum)</span>
              <select
                className="input sela-tabular"
                aria-label="Jelang tenggat"
                value={settings.beforeDueHours}
                disabled={!settings.reminderEnabled}
                onChange={(e) =>
                  void save(
                    { beforeDueHours: Number(e.target.value) },
                    `Pengingat jelang tenggat diatur ${e.target.value} jam sebelumnya.`
                  )
                }
              >
                {[0, 1, 2, 3, 4, 6, 12, 24].map((h) => (
                  <option key={h} value={h}>
                    {h === 0 ? 'Nonaktif' : `${h} jam sebelum`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="tone-group">
            <span className="field-label">Pratinjau 3 nada adaptif</span>
            <div className="tone-buttons" role="group" aria-label="Pratinjau nada pengingat">
              {TONES.map((t) => (
                <TouchButton
                  key={t.id}
                  variant="glass"
                  disabled={previewing !== null}
                  onClick={() => void previewTone(t.id, t.freq)}
                >
                  Nada {t.label}
                </TouchButton>
              ))}
            </div>
            <p className="hint">Halus: progres &gt;= 75% · Sedang: H-2/H-1 · Mendesak: jelang tenggat.</p>
          </div>

          <div className="theme-group">
            <span className="field-label">Tema tampilan</span>
            <div className="segmented" role="radiogroup" aria-label="Tema tampilan">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={settings.theme === t.id}
                  onClick={() => void save({ theme: t.id }, `Tema diubah ke ${t.label}.`)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </GlassCard>

        <AuthPanel initialPairPayload={initialPairPayload} onPairHandled={onPairHandled} />

        <GlassCard variant="elevated" className="settings-card" aria-labelledby="export-heading">
          <h2 id="export-heading" className="section-title">
            Ekspor kalender & backup
          </h2>
          <p className="hint">
            Bawa jadwal tenggat ke Google Calendar / Apple Calendar (.ics) atau simpan cadangan JSON portabel.
          </p>
          <div className="tone-buttons">
            <TouchButton
              variant="glass"
              onClick={() => {
                const ics = exportTasksToIcs(tasks, { now: now() });
                triggerDownload('sela-tugas.ics', ics, 'text/calendar;charset=utf-8');
                onNotice('Jadwal tenggat diekspor ke sela-tugas.ics.');
              }}
            >
              Ekspor Kalender (.ics)
            </TouchButton>
            <TouchButton
              variant="glass"
              onClick={() => {
                const json = exportBackupJson(tasks, settings, now());
                triggerDownload('sela-tugas-backup.json', json, 'application/json;charset=utf-8');
                onNotice('Backup portabel diunduh ke sela-tugas-backup.json.');
              }}
            >
              Unduh Backup (.json)
            </TouchButton>
            <TouchButton variant="ghost" onClick={() => backupInputRef.current?.click()}>
              Impor Backup (.json)
            </TouchButton>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              aria-label="Pilih file backup JSON"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                setError(null);
                try {
                  const parsed = parseBackupJson(await file.text());
                  for (const task of parsed.tasks) {
                    if (task.deletedAt) continue;
                    await sync.createTask({
                      title: task.title,
                      course: task.course,
                      description: task.description,
                      dueDate: task.dueDate,
                      dueTime: task.dueTime,
                      priority: task.priority,
                      status: task.status,
                      estimatedMinutes: task.estimatedMinutes,
                      subtasks: task.subtasks.map((s) => ({
                        title: s.title,
                        estimatedMinutes: s.estimatedMinutes,
                        done: s.done,
                        position: s.position
                      }))
                    });
                  }
                  await save(parsed.settings);
                  onNotice(
                    `Berhasil mengimpor ${parsed.tasks.length} tugas${parsed.skippedCount > 0 ? ` (${parsed.skippedCount} dilewati)` : ''}.`
                  );
                } catch (err) {
                  setError(errorMessage(err));
                }
              }}
            />
          </div>
        </GlassCard>
      </div>
    </section>
  );
}
