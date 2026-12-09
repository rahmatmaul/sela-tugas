import type { Task } from '@sela/contracts';
import { useAppServices } from '../providers/AppServicesContext';
import { daysAwayLabel, formatDayLabel, toIsoDate } from '../lib/dates';
import { DeadlineRadar } from '../components/DeadlineRadar';
import { TaskCard } from '../components/TaskCard';

export interface TimelineViewProps {
  tasks: Task[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  onOpenTask: (task: Task) => void;
  showRadar?: boolean;
}

/** Timeline Hari Ini → Tenggat, dikelompokkan per tanggal + filter dari radar. */
export function TimelineView({ tasks, selectedDate, onSelectDate, onOpenTask, showRadar = true }: TimelineViewProps) {
  const { now } = useAppServices();
  const current = now();
  const today = toIsoDate(current);
  const active = tasks
    .filter((t) => t.status === 'active' && t.dueDate)
    .filter((t) => (selectedDate ? t.dueDate === selectedDate : true));

  const groups = new Map<string, Task[]>();
  for (const task of active) {
    const key = task.dueDate!;
    groups.set(key, [...(groups.get(key) ?? []), task]);
  }
  const done = tasks.filter((t) => t.status === 'done');

  return (
    <section className="view" aria-labelledby="timeline-title">
      <header className="view-head">
        <h1 id="timeline-title" className="view-title">
          Timeline
        </h1>
        <p className="view-sub">Hari ini sampai tenggat terjauh. Ketuk hari di radar untuk memfilter.</p>
      </header>
      {showRadar && (
        <DeadlineRadar tasks={tasks} now={current} selectedDate={selectedDate} onSelectDate={onSelectDate} />
      )}
      {active.length === 0 ? (
        <div className="empty">
          <p>{selectedDate ? `Tidak ada tugas pada ${formatDayLabel(selectedDate)}.` : 'Belum ada tugas aktif bertenggat.'}</p>
        </div>
      ) : (
        <div className="timeline" data-testid="timeline-list">
          {Array.from(groups.entries()).map(([date, items]) => (
            <section key={date} className="timeline-group" aria-label={formatDayLabel(date)}>
              <h2 className="timeline-date">
                {formatDayLabel(date)}
                <span className="hint sela-tabular"> · {daysAwayLabel(date, today)}</span>
              </h2>
              <ul className="task-list">
                {items.map((task) => (
                  <li key={task.id}>
                    <TaskCard task={task} todayIso={today} onOpen={onOpenTask} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {!selectedDate && done.length > 0 && (
        <details className="done-list">
          <summary>Selesai ({done.length})</summary>
          <ul className="task-list">
            {done.map((task) => (
              <li key={task.id}>
                <TaskCard task={task} todayIso={today} onOpen={onOpenTask} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
