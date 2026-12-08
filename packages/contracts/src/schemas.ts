import { z } from 'zod';
import { LIMITS } from './types';

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_24H_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidCalendarDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parts = value.split('-').map(Number);
  const year = parts[0]!;
  const month = parts[1]!;
  const day = parts[2]!;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const TaskStatusSchema = z.enum(['inbox', 'active', 'done']);
export const TaskPrioritySchema = z.enum(['low', 'medium', 'high']);
export const AlarmStageSchema = z.enum(['h3', 'h2', 'h1', 'before_due', 'snooze']);
export const AlarmToneSchema = z.enum(['gentle', 'medium', 'urgent']);

export const CalendarDateSchema = z
  .string()
  .refine(isValidCalendarDate, 'Tanggal harus format YYYY-MM-DD yang valid.');

export const DueTimeSchema = z
  .string()
  .regex(TIME_24H_RE, 'Jam tenggat harus format HH:mm (24 jam).');

export const SubtaskSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  title: z.string().trim().min(1).max(LIMITS.TITLE_MAX),
  estimatedMinutes: z.number().int().min(5).max(480),
  done: z.boolean(),
  position: z.number().int().min(0)
});

export const AttachmentSchema = z.object({
  id: z.string().min(1),
  taskId: z.string().min(1),
  name: z.string().trim().min(1).max(255),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().min(1).max(LIMITS.MAX_ATTACHMENT_BYTES),
  storagePath: z.string().min(1),
  publicUrl: z.string().url().optional()
});

export const TaskSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().trim().min(1).max(LIMITS.TITLE_MAX),
    course: z.string().trim().max(LIMITS.COURSE_MAX),
    description: z.string().max(LIMITS.DESCRIPTION_MAX),
    dueDate: CalendarDateSchema.nullable(),
    dueTime: DueTimeSchema.nullable(),
    priority: TaskPrioritySchema,
    status: TaskStatusSchema,
    estimatedMinutes: z.number().int().min(5).max(1440),
    subtasks: z.array(SubtaskSchema),
    attachments: z.array(AttachmentSchema).max(LIMITS.MAX_ATTACHMENTS),
    snoozedUntil: z.string().datetime().nullable(),
    version: z.number().int().min(1),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    deletedAt: z.string().datetime().nullable()
  })
  .superRefine((task, ctx) => {
    if (task.status !== 'inbox' && task.dueDate === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Tanggal tenggat wajib diisi untuk tugas aktif atau selesai.'
      });
    }
  });

export const CreateTaskInputSchema = z
  .object({
    id: z.string().min(1).optional(),
    title: z.string().trim().max(LIMITS.TITLE_MAX).optional(),
    course: z.string().trim().max(LIMITS.COURSE_MAX).default(''),
    description: z.string().max(LIMITS.DESCRIPTION_MAX).default(''),
    dueDate: CalendarDateSchema.nullable().optional(),
    dueTime: DueTimeSchema.nullable().optional(),
    priority: TaskPrioritySchema.default('medium'),
    status: TaskStatusSchema.optional(),
    estimatedMinutes: z.number().int().min(5).max(1440).default(LIMITS.DEFAULT_ESTIMATED_MINUTES),
    subtasks: z
      .array(
        z.object({
          id: z.string().min(1).optional(),
          title: z.string().trim().min(1).max(LIMITS.TITLE_MAX),
          estimatedMinutes: z.number().int().min(5).max(480).default(20),
          done: z.boolean().default(false),
          position: z.number().int().min(0).optional()
        })
      )
      .default([])
  })
  .superRefine((input, ctx) => {
    const resolvedStatus = input.status ?? (input.dueDate ? 'active' : 'inbox');
    const trimmedTitle = input.title?.trim() ?? '';
    if (resolvedStatus !== 'inbox' && trimmedTitle.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['title'],
        message: 'Nama tugas wajib diisi.'
      });
    }
    if (resolvedStatus !== 'inbox' && !input.dueDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Tanggal tenggat wajib diisi untuk tugas di luar Inbox.'
      });
    }
  });

export const UpdateTaskInputSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().min(1),
  title: z.string().trim().min(1).max(LIMITS.TITLE_MAX).optional(),
  course: z.string().trim().max(LIMITS.COURSE_MAX).optional(),
  description: z.string().max(LIMITS.DESCRIPTION_MAX).optional(),
  dueDate: CalendarDateSchema.nullable().optional(),
  dueTime: DueTimeSchema.nullable().optional(),
  priority: TaskPrioritySchema.optional(),
  status: TaskStatusSchema.optional(),
  estimatedMinutes: z.number().int().min(5).max(1440).optional(),
  subtasks: z.array(SubtaskSchema).optional(),
  snoozedUntil: z.string().datetime().nullable().optional()
});

export const UserSettingsSchema = z.object({
  reminderEnabled: z.boolean(),
  reminderHour: z.number().int().min(0).max(23),
  reminderMinute: z.number().int().min(0).max(59),
  beforeDueHours: z.number().int().min(0).max(24),
  theme: z.enum(['system', 'light', 'dark']),
  notchTrigger: z.enum(['hover', 'click', 'shortcut']),
  notchMonitor: z.enum(['primary', 'active'])
});

export const ScheduledAlarmSchema = z.object({
  alarmId: z.string().min(1),
  taskId: z.string().min(1),
  triggerAtEpochMs: z.number().int().positive(),
  stage: AlarmStageSchema,
  tone: AlarmToneSchema,
  title: z.string().min(1).max(LIMITS.TITLE_MAX),
  body: z.string().min(1).max(300)
});

export const NativePendingActionSchema = z.object({
  taskId: z.string().min(1),
  action: z.enum(['snooze_2h', 'mark_done']),
  triggeredAt: z.string().datetime()
});
