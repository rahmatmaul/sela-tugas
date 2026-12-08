import {
  LIMITS,
  type AlarmStage,
  type AlarmTone,
  type ScheduledAlarm,
  type Task,
  type UserSettings
} from '@sela/contracts';

function parseCalendarParts(dueDate: string): [number, number, number] {
  const parts = dueDate.split('-').map(Number);
  return [parts[0]!, parts[1]! - 1, parts[2]!];
}

function getTaskProgress(task: Task): number {
  if (task.subtasks.length === 0) return 0;
  const doneCount = task.subtasks.filter(sub => sub.done).length;
  return doneCount / task.subtasks.length;
}

function buildAlarmBody(
  task: Task,
  stage: AlarmStage,
  progress: number,
  beforeDueHours: number
): string {
  const prefix = task.course ? `[${task.course}] ` : '';
  const dueTimeLabel = task.dueTime ?? LIMITS.DEFAULT_DUE_TIME;

  if (progress >= 0.75) {
    const pct = Math.round(progress * 100);
    return `${prefix}Progres sudah ${pct}%! Tinggal sedikit lagi untuk menuntaskan "${task.title}" (tenggat ${dueTimeLabel}).`.slice(0, 300);
  }

  switch (stage) {
    case 'h3':
      return `${prefix}Pengingat H-3: "${task.title}" jatuh tempo 3 hari lagi pukul ${dueTimeLabel}.`.slice(0, 300);
    case 'h2':
      return `${prefix}Pengingat H-2: "${task.title}" jatuh tempo 2 hari lagi pukul ${dueTimeLabel}.`.slice(0, 300);
    case 'h1':
      return `${prefix}Besok tenggat! Segera lanjutkan "${task.title}" sebelum pukul ${dueTimeLabel}.`.slice(0, 300);
    case 'before_due':
      return `${prefix}Tenggat ${beforeDueHours} jam lagi! Selesaikan "${task.title}" sebelum pukul ${dueTimeLabel}.`.slice(0, 300);
    case 'snooze':
      return `${prefix}Pengingat tunda: saatnya lanjutkan "${task.title}" (tenggat ${dueTimeLabel}).`.slice(0, 300);
  }
}

export function computeScheduledAlarms(
  tasks: Task[],
  settings: UserSettings,
  now: Date
): ScheduledAlarm[] {
  if (!settings.reminderEnabled) {
    return [];
  }

  const nowMs = now.getTime();
  const alarms: ScheduledAlarm[] = [];

  for (const task of tasks) {
    if (task.deletedAt !== null || task.status !== 'active' || !task.dueDate) {
      continue;
    }

    const [year, month, day] = parseCalendarParts(task.dueDate);
    const [dueHourStr, dueMinStr] = (task.dueTime ?? LIMITS.DEFAULT_DUE_TIME).split(':');
    const dueEpochMs = new Date(
      year,
      month,
      day,
      Number(dueHourStr),
      Number(dueMinStr),
      0,
      0
    ).getTime();

    const progress = getTaskProgress(task);
    const isGentleProgress = progress >= 0.75;

    const snoozeMs = task.snoozedUntil ? Date.parse(task.snoozedUntil) : Number.NaN;
    const isSnoozed = Number.isFinite(snoozeMs) && snoozeMs > nowMs;
    const minTriggerMs = isSnoozed ? snoozeMs : nowMs;

    if (isSnoozed) {
      alarms.push({
        alarmId: `${task.id}:snooze`,
        taskId: task.id,
        triggerAtEpochMs: Math.round(snoozeMs),
        stage: 'snooze',
        tone: isGentleProgress ? 'gentle' : 'medium',
        title: task.title.slice(0, LIMITS.TITLE_MAX),
        body: buildAlarmBody(task, 'snooze', progress, settings.beforeDueHours)
      });
    }

    const stageDefs: Array<{ stage: AlarmStage; baseTone: AlarmTone; triggerMs: number }> = [
      {
        stage: 'h3',
        baseTone: 'gentle',
        triggerMs: new Date(year, month, day - 3, settings.reminderHour, settings.reminderMinute, 0, 0).getTime()
      },
      {
        stage: 'h2',
        baseTone: 'medium',
        triggerMs: new Date(year, month, day - 2, settings.reminderHour, settings.reminderMinute, 0, 0).getTime()
      },
      {
        stage: 'h1',
        baseTone: 'medium',
        triggerMs: new Date(year, month, day - 1, settings.reminderHour, settings.reminderMinute, 0, 0).getTime()
      }
    ];

    if (settings.beforeDueHours > 0) {
      stageDefs.push({
        stage: 'before_due',
        baseTone: 'urgent',
        triggerMs: dueEpochMs - settings.beforeDueHours * 60 * 60 * 1000
      });
    }

    for (const def of stageDefs) {
      if (def.triggerMs <= minTriggerMs) {
        continue;
      }

      alarms.push({
        alarmId: `${task.id}:${def.stage}`,
        taskId: task.id,
        triggerAtEpochMs: Math.round(def.triggerMs),
        stage: def.stage,
        tone: isGentleProgress ? 'gentle' : def.baseTone,
        title: task.title.slice(0, LIMITS.TITLE_MAX),
        body: buildAlarmBody(task, def.stage, progress, settings.beforeDueHours)
      });
    }
  }

  alarms.sort((a, b) => {
    if (a.triggerAtEpochMs !== b.triggerAtEpochMs) {
      return a.triggerAtEpochMs - b.triggerAtEpochMs;
    }
    if (a.taskId !== b.taskId) {
      return a.taskId.localeCompare(b.taskId);
    }
    return a.stage.localeCompare(b.stage);
  });

  return alarms;
}
