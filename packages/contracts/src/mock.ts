import type {
  AuthAdapter,
  NativeAlarmBridge,
  SyncAdapter,
  UploadAttachmentInput
} from './adapters';
import {
  CreateTaskInputSchema,
  ScheduledAlarmSchema,
  TaskSchema,
  UpdateTaskInputSchema,
  UserSettingsSchema
} from './schemas';
import {
  LIMITS,
  type AlarmTone,
  type Attachment,
  type AuthSession,
  type CreateTaskInput,
  type NativePendingAction,
  type ScheduledAlarm,
  type Task,
  type UpdateTaskInput,
  type UserSettings
} from './types';

function addDaysIso(baseDate: string, days: number): string {
  const parts = baseDate.split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]! + days));
  return dt.toISOString().slice(0, 10);
}

const BASE_DAY = '2026-12-08';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  reminderEnabled: true,
  reminderHour: 19,
  reminderMinute: 0,
  beforeDueHours: 2,
  theme: 'system',
  notchTrigger: 'hover',
  notchMonitor: 'primary'
};

export const MOCK_TASKS_V2: Task[] = [
  {
    id: 'task-imk-makalah',
    title: 'Makalah Evaluasi Heuristik Liquid Glass',
    course: 'Interaksi Manusia & Komputer',
    description: 'Bandingkan kontras, keterbacaan, dan alur tangkap cepat pada layar mobile.',
    dueDate: addDaysIso(BASE_DAY, 1),
    dueTime: '23:59',
    priority: 'high',
    status: 'active',
    estimatedMinutes: 75,
    subtasks: [
      {
        id: 'sub-imk-1',
        taskId: 'task-imk-makalah',
        title: 'Kumpulkan 3 referensi studi aksesibilitas',
        estimatedMinutes: 20,
        done: true,
        position: 0
      },
      {
        id: 'sub-imk-2',
        taskId: 'task-imk-makalah',
        title: 'Tulis analisis 5 prinsip evaluasi',
        estimatedMinutes: 25,
        done: false,
        position: 1
      },
      {
        id: 'sub-imk-3',
        taskId: 'task-imk-makalah',
        title: 'Rapikan daftar pustaka & ekspor PDF',
        estimatedMinutes: 15,
        done: false,
        position: 2
      }
    ],
    attachments: [],
    snoozedUntil: null,
    version: 1,
    createdAt: '2026-12-07T08:00:00.000Z',
    updatedAt: '2026-12-08T07:00:00.000Z',
    deletedAt: null
  },
  {
    id: 'task-basdat-laprak',
    title: 'Laporan Praktikum Normalisasi 3NF & Indeks',
    course: 'Basis Data',
    description: 'Sertakan query EXPLAIN ANALYZE sebelum dan sesudah indeks komposit.',
    dueDate: addDaysIso(BASE_DAY, 2),
    dueTime: '18:00',
    priority: 'medium',
    status: 'active',
    estimatedMinutes: 60,
    subtasks: [
      {
        id: 'sub-bd-1',
        taskId: 'task-basdat-laprak',
        title: 'Desain ERD & tabel 3NF',
        estimatedMinutes: 20,
        done: true,
        position: 0
      },
      {
        id: 'sub-bd-2',
        taskId: 'task-basdat-laprak',
        title: 'Jalankan benchmark query lokal',
        estimatedMinutes: 15,
        done: true,
        position: 1
      },
      {
        id: 'sub-bd-3',
        taskId: 'task-basdat-laprak',
        title: 'Tulis kesimpulan eksperimen',
        estimatedMinutes: 15,
        done: true,
        position: 2
      },
      {
        id: 'sub-bd-4',
        taskId: 'task-basdat-laprak',
        title: 'Cek format cover & unggah ke LMS',
        estimatedMinutes: 10,
        done: false,
        position: 3
      }
    ],
    attachments: [],
    snoozedUntil: null,
    version: 2,
    createdAt: '2026-12-06T09:00:00.000Z',
    updatedAt: '2026-12-08T08:00:00.000Z',
    deletedAt: null
  },
  {
    id: 'task-jarkom-slide',
    title: 'Slide Presentasi Arsitektur DNS & TLS',
    course: 'Jaringan Komputer',
    description: 'Fokus pada handshake TLS 1.3 dan diagram urutan paket.',
    dueDate: addDaysIso(BASE_DAY, 3),
    dueTime: '13:00',
    priority: 'medium',
    status: 'active',
    estimatedMinutes: 45,
    subtasks: [],
    attachments: [],
    snoozedUntil: null,
    version: 1,
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: '2026-12-07T10:00:00.000Z',
    deletedAt: null
  },
  {
    id: 'task-inbox-papan',
    title: 'Foto papan tulis tugas kelompok RPL',
    course: 'Rekayasa Perangkat Lunak',
    description: 'Tadi dosen sebut batas minggu depan, perlu cek ulang rubrik di grup kelas.',
    dueDate: null,
    dueTime: null,
    priority: 'low',
    status: 'inbox',
    estimatedMinutes: 20,
    subtasks: [],
    attachments: [],
    snoozedUntil: null,
    version: 1,
    createdAt: '2026-12-08T09:15:00.000Z',
    updatedAt: '2026-12-08T09:15:00.000Z',
    deletedAt: null
  },
  {
    id: 'task-selesai-kuis',
    title: 'Kuis Pemodelan Proses Bisnis',
    course: 'Integrasi Sistem',
    description: 'Sudah dikumpulkan melalui portal akademik.',
    dueDate: BASE_DAY,
    dueTime: '12:00',
    priority: 'low',
    status: 'done',
    estimatedMinutes: 25,
    subtasks: [],
    attachments: [],
    snoozedUntil: null,
    version: 2,
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-08T04:00:00.000Z',
    deletedAt: null
  }
];

function cloneTask(task: Task): Task {
  return {
    ...task,
    subtasks: task.subtasks.map((s) => ({ ...s })),
    attachments: task.attachments.map((a) => ({ ...a }))
  };
}

function sortTasks(items: Task[]): Task[] {
  return [...items]
    .filter((t) => t.deletedAt === null)
    .sort((a, b) => {
      if (a.dueDate && b.dueDate) {
        const cmp = `${a.dueDate}T${a.dueTime ?? '23:59'}`.localeCompare(
          `${b.dueDate}T${b.dueTime ?? '23:59'}`
        );
        if (cmp !== 0) return cmp;
      } else if (a.dueDate && !b.dueDate) {
        return -1;
      } else if (!a.dueDate && b.dueDate) {
        return 1;
      }
      return a.createdAt.localeCompare(b.createdAt);
    });
}

export function computeTaskProgress(task: Task): number {
  if (task.status === 'done') return 100;
  if (task.subtasks.length === 0) return 0;
  const completed = task.subtasks.filter((s) => s.done).length;
  return Math.round((completed / task.subtasks.length) * 100);
}

export function createMockSyncAdapter(seed: Task[] = MOCK_TASKS_V2): SyncAdapter {
  let seq = 1;
  let store: Task[] = seed.map(cloneTask);
  let settings: UserSettings = { ...DEFAULT_USER_SETTINGS };
  const listeners = new Set<(tasks: Task[]) => void>();

  const notify = () => {
    const snapshot = sortTasks(store).map(cloneTask);
    for (const listener of listeners) {
      listener(snapshot);
    }
  };

  return {
    async listTasks(): Promise<Task[]> {
      return sortTasks(store).map(cloneTask);
    },

    async createTask(rawInput: CreateTaskInput): Promise<Task> {
      const parsed = CreateTaskInputSchema.parse(rawInput);
      const nowIso = new Date().toISOString();
      const id = parsed.id ?? `mock-task-${seq++}`;
      const status = parsed.status ?? (parsed.dueDate ? 'active' : 'inbox');
      const title =
        parsed.title && parsed.title.trim().length > 0
          ? parsed.title.trim()
          : LIMITS.DEFAULT_INBOX_TITLE;
      const dueDate = parsed.dueDate ?? null;
      const dueTime = dueDate ? (parsed.dueTime ?? LIMITS.DEFAULT_DUE_TIME) : null;

      const task: Task = TaskSchema.parse({
        id,
        title,
        course: parsed.course,
        description: parsed.description,
        dueDate,
        dueTime,
        priority: parsed.priority,
        status,
        estimatedMinutes: parsed.estimatedMinutes,
        subtasks: parsed.subtasks.map((st, idx) => ({
          id: st.id ?? `${id}-sub-${idx + 1}`,
          taskId: id,
          title: st.title,
          estimatedMinutes: st.estimatedMinutes,
          done: st.done,
          position: st.position ?? idx
        })),
        attachments: [],
        snoozedUntil: null,
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null
      });

      store = [...store, task];
      notify();
      return cloneTask(task);
    },

    async updateTask(rawInput: UpdateTaskInput): Promise<Task> {
      const parsed = UpdateTaskInputSchema.parse(rawInput);
      const index = store.findIndex((t) => t.id === parsed.id && t.deletedAt === null);
      if (index === -1) {
        throw new Error('Tugas tidak ditemukan.');
      }
      const existing = store[index]!;
      if (existing.version !== parsed.version) {
        throw new Error('Konflik versi tugas. Muat ulang data terbaru.');
      }

      const nextStatus = parsed.status ?? existing.status;
      const nextDueDate = parsed.dueDate !== undefined ? parsed.dueDate : existing.dueDate;
      const nextDueTime =
        nextDueDate === null
          ? null
          : parsed.dueTime !== undefined
            ? parsed.dueTime
            : (existing.dueTime ?? LIMITS.DEFAULT_DUE_TIME);

      const updated: Task = TaskSchema.parse({
        ...existing,
        title: parsed.title ?? existing.title,
        course: parsed.course ?? existing.course,
        description: parsed.description ?? existing.description,
        dueDate: nextDueDate,
        dueTime: nextDueTime,
        priority: parsed.priority ?? existing.priority,
        status: nextStatus,
        estimatedMinutes: parsed.estimatedMinutes ?? existing.estimatedMinutes,
        subtasks: parsed.subtasks ?? existing.subtasks,
        snoozedUntil:
          parsed.snoozedUntil !== undefined ? parsed.snoozedUntil : existing.snoozedUntil,
        version: existing.version + 1,
        updatedAt: new Date().toISOString()
      });

      store[index] = updated;
      notify();
      return cloneTask(updated);
    },

    async deleteTask(id: string): Promise<void> {
      const index = store.findIndex((t) => t.id === id && t.deletedAt === null);
      if (index === -1) return;
      store[index] = {
        ...store[index]!,
        deletedAt: new Date().toISOString(),
        version: store[index]!.version + 1
      };
      notify();
    },

    async toggleSubtask(taskId: string, subtaskId: string, done: boolean): Promise<Task> {
      const existing = store.find((t) => t.id === taskId && t.deletedAt === null);
      if (!existing) throw new Error('Tugas tidak ditemukan.');
      const nextSubtasks = existing.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, done } : s
      );
      return this.updateTask({
        id: taskId,
        version: existing.version,
        subtasks: nextSubtasks
      });
    },

    async uploadAttachment(taskId: string, file: UploadAttachmentInput): Promise<Attachment> {
      const index = store.findIndex((t) => t.id === taskId && t.deletedAt === null);
      if (index === -1) throw new Error('Tugas tidak ditemukan.');
      const existing = store[index]!;
      if (existing.attachments.length >= LIMITS.MAX_ATTACHMENTS) {
        throw new Error(`Maksimal ${LIMITS.MAX_ATTACHMENTS} lampiran per tugas.`);
      }
      if (file.sizeBytes > LIMITS.MAX_ATTACHMENT_BYTES) {
        throw new Error('Ukuran file melebihi batas 6 MiB.');
      }
      const attachment: Attachment = {
        id: `mock-att-${seq++}`,
        taskId,
        name: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        storagePath: `mock/${taskId}/${file.name}`
      };
      store[index] = {
        ...existing,
        attachments: [...existing.attachments, attachment],
        version: existing.version + 1,
        updatedAt: new Date().toISOString()
      };
      notify();
      return { ...attachment };
    },

    async removeAttachment(taskId: string, attachmentId: string): Promise<void> {
      const index = store.findIndex((t) => t.id === taskId && t.deletedAt === null);
      if (index === -1) return;
      const existing = store[index]!;
      store[index] = {
        ...existing,
        attachments: existing.attachments.filter((a) => a.id !== attachmentId),
        version: existing.version + 1,
        updatedAt: new Date().toISOString()
      };
      notify();
    },

    async getSettings(): Promise<UserSettings> {
      return { ...settings };
    },

    async updateSettings(patch: Partial<UserSettings>): Promise<UserSettings> {
      settings = UserSettingsSchema.parse({ ...settings, ...patch });
      return { ...settings };
    },

    subscribe(listener: (tasks: Task[]) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}

export function createMockAuthAdapter(initialSession?: AuthSession): AuthAdapter {
  let session: AuthSession = initialSession ?? {
    mode: 'guest',
    userId: null,
    email: null
  };
  let pendingOtpEmail: string | null = null;
  const listeners = new Set<(next: AuthSession) => void>();

  const emit = () => {
    for (const cb of listeners) cb({ ...session });
  };

  return {
    async getSession(): Promise<AuthSession> {
      return { ...session };
    },

    async signInWithEmailOtp(email: string): Promise<void> {
      if (!email.includes('@')) throw new Error('Format email tidak valid.');
      pendingOtpEmail = email.trim().toLowerCase();
    },

    async verifyEmailOtp(email: string, token: string): Promise<AuthSession> {
      const normalized = email.trim().toLowerCase();
      if (pendingOtpEmail && pendingOtpEmail !== normalized) {
        throw new Error('Email OTP tidak cocok.');
      }
      if (!/^\d{6}$/.test(token.trim())) {
        throw new Error('Kode OTP harus 6 digit angka.');
      }
      session = {
        mode: 'authenticated',
        userId: `mock-user-${normalized.replace(/[^a-z0-9]/g, '-')}`,
        email: normalized
      };
      pendingOtpEmail = null;
      emit();
      return { ...session };
    },

    async signInWithPassword(email: string, password: string): Promise<AuthSession> {
      if (!email.includes('@')) throw new Error('Format email tidak valid.');
      if (password.length < 6) throw new Error('Kata sandi minimal 6 karakter.');
      const normalized = email.trim().toLowerCase();
      session = {
        mode: 'authenticated',
        userId: `mock-user-${normalized.replace(/[^a-z0-9]/g, '-')}`,
        email: normalized
      };
      emit();
      return { ...session };
    },

    async signUpWithPassword(email: string, password: string): Promise<AuthSession> {
      return this.signInWithPassword(email, password);
    },

    async signOut(): Promise<void> {
      session = { mode: 'guest', userId: null, email: null };
      emit();
    },

    onAuthChange(cb: (next: AuthSession) => void): () => void {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    }
  };
}

export function createMockAlarmBridge(
  initialPending: NativePendingAction[] = []
): NativeAlarmBridge & {
  getSyncedAlarms(): ScheduledAlarm[];
  getLastPreviewedTone(): AlarmTone | null;
} {
  let synced: ScheduledAlarm[] = [];
  let pending: NativePendingAction[] = [...initialPending];
  let lastTone: AlarmTone | null = null;

  return {
    async syncAlarms(alarms: ScheduledAlarm[]): Promise<void> {
      synced = alarms.map((a) => ScheduledAlarmSchema.parse(a));
    },
    async previewTone(tone: AlarmTone): Promise<void> {
      lastTone = tone;
    },
    async drainPendingActions(): Promise<NativePendingAction[]> {
      const drained = [...pending];
      pending = [];
      return drained;
    },
    getSyncedAlarms() {
      return [...synced];
    },
    getLastPreviewedTone() {
      return lastTone;
    }
  };
}
