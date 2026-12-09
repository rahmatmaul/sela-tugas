import type {
  AlarmTone,
  Attachment,
  AuthSession,
  CreateTaskInput,
  NativePendingAction,
  ParsedTaskInput,
  ScheduledAlarm,
  SelaRecommendation,
  Task,
  UpdateTaskInput,
  UserSettings
} from './types';

export interface UploadAttachmentInput {
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob | Uint8Array;
}

export interface SyncAdapter {
  listTasks(): Promise<Task[]>;
  createTask(input: CreateTaskInput): Promise<Task>;
  updateTask(input: UpdateTaskInput): Promise<Task>;
  deleteTask(id: string): Promise<void>;
  toggleSubtask(taskId: string, subtaskId: string, done: boolean): Promise<Task>;
  uploadAttachment(taskId: string, file: UploadAttachmentInput): Promise<Attachment>;
  removeAttachment(taskId: string, attachmentId: string): Promise<void>;
  getSettings(): Promise<UserSettings>;
  updateSettings(patch: Partial<UserSettings>): Promise<UserSettings>;
  subscribe(listener: (tasks: Task[]) => void): () => void;
}

export interface AuthAdapter {
  getSession(): Promise<AuthSession>;
  signInWithEmailOtp(email: string): Promise<void>;
  verifyEmailOtp(email: string, token: string): Promise<AuthSession>;
  signInWithPassword(email: string, password: string): Promise<AuthSession>;
  signUpWithPassword(email: string, password: string): Promise<AuthSession>;
  signOut(): Promise<void>;
  onAuthChange(cb: (session: AuthSession) => void): () => void;
}

export interface NativeAlarmBridge {
  syncAlarms(alarms: ScheduledAlarm[]): Promise<void>;
  previewTone(tone: AlarmTone): Promise<void>;
  drainPendingActions(): Promise<NativePendingAction[]>;
}

export interface SmartParser {
  parseIndonesianTaskInput(raw: string, now: Date): ParsedTaskInput;
}

export interface SelaEngine {
  recommendSelaWork(tasks: Task[], availableMinutes: number, now: Date): SelaRecommendation | null;
  computeScheduledAlarms(tasks: Task[], settings: UserSettings, now: Date): ScheduledAlarm[];
}
