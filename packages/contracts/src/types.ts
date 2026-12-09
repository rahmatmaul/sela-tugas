export type TaskStatus = 'inbox' | 'active' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type AlarmStage = 'h3' | 'h2' | 'h1' | 'before_due' | 'snooze';
export type AlarmTone = 'gentle' | 'medium' | 'urgent';
export type ThemeMode = 'system' | 'light' | 'dark';
export type NotchTrigger = 'hover' | 'click' | 'shortcut';
export type NotchMonitor = 'primary' | 'active';
export type NativeActionType = 'snooze_2h' | 'mark_done';

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  estimatedMinutes: number;
  done: boolean;
  position: number;
}

export interface Attachment {
  id: string;
  taskId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  publicUrl?: string;
}

export interface Task {
  id: string;
  title: string;
  course: string;
  description: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  estimatedMinutes: number;
  subtasks: Subtask[];
  attachments: Attachment[];
  snoozedUntil: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CreateTaskInput {
  id?: string;
  title?: string;
  course?: string;
  description?: string;
  dueDate?: string | null;
  dueTime?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  estimatedMinutes?: number;
  subtasks?: Array<{
    id?: string;
    title: string;
    estimatedMinutes?: number;
    done?: boolean;
    position?: number;
  }>;
}

export interface UpdateTaskInput {
  id: string;
  version: number;
  title?: string;
  course?: string;
  description?: string;
  dueDate?: string | null;
  dueTime?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  estimatedMinutes?: number;
  subtasks?: Subtask[];
  snoozedUntil?: string | null;
}

export interface UserSettings {
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  beforeDueHours: number;
  theme: ThemeMode;
  notchTrigger: NotchTrigger;
  notchMonitor: NotchMonitor;
}

export interface AuthSession {
  mode: 'guest' | 'authenticated';
  userId: string | null;
  email: string | null;
}

export interface ScheduledAlarm {
  alarmId: string;
  taskId: string;
  triggerAtEpochMs: number;
  stage: AlarmStage;
  tone: AlarmTone;
  title: string;
  body: string;
}

export interface NativePendingAction {
  taskId: string;
  action: NativeActionType;
  triggeredAt: string;
}

export interface ParsedTaskInput {
  title: string;
  course: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  estimatedMinutes: number;
  status: 'inbox' | 'active';
}

export interface SelaRecommendation {
  task: Task;
  subtask: Subtask | null;
  estimatedMinutes: number;
  reason: string;
}

export const LIMITS = {
  TITLE_MAX: 140,
  COURSE_MAX: 100,
  DESCRIPTION_MAX: 5000,
  MAX_ATTACHMENTS: 4,
  MAX_ATTACHMENT_BYTES: 6 * 1024 * 1024,
  MAX_VN_SECONDS: 60,
  DEFAULT_INBOX_TITLE: 'Catatan cepat',
  DEFAULT_DUE_TIME: '23:59',
  DEFAULT_ESTIMATED_MINUTES: 25
} as const;
