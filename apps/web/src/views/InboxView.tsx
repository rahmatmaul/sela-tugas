import { useState } from 'react';
import { TouchButton } from '@sela/ui';
import { LIMITS, type Task } from '@sela/contracts';
import { useAppServices } from '../providers/AppServicesContext';
import { toIsoDate } from '../lib/dates';
import { errorMessage } from '../lib/taskActions';
import { TaskCard } from '../components/TaskCard';
import { IconCalendar } from '../components/icons';

export interface InboxViewProps {
  tasks: Task[];
  onOpenTask: (task: Task) => void;
  onCapture: () => void;
  onNotice: (message: string) => void;
}

function ScheduleInline({ task, onDone, onNotice }: { task: Task; onDone: () => void; onNotice: (m: string) => void }) {
  const { sync, now } = useAppServices();
  const [date, setDate] = useState(task.dueDate ?? toIsoDate(now()));
  const [time, setTime] = useState(task.dueTime ?? LIMITS.DEFAULT_DUE_TIME);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="schedule-inline"
      aria-label={`Atur tenggat ${task.title}`}
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await sync.updateTask({ id: task.id, version: task.version, dueDate: date, dueTime: time, status: 'active' });
          onNotice(`"${task.title}" dijadwalkan.`);
          onDone();
        } catch (err) {
          setError(errorMessage(err));
        }
      }}
    >
      <input type="date" className="input sela-tabular" aria-label="Tanggal tenggat" required value={date} onChange={(e) => setDate(e.target.value)} />
      <input type="time" className="input sela-tabular" aria-label="Jam tenggat" required value={time} onChange={(e) => setTime(e.target.value)} />
      <TouchButton type="submit" variant="primary">
        Jadwalkan
      </TouchButton>
      <TouchButton variant="ghost" onClick={onDone}>
        Batal
      </TouchButton>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function InboxView({ tasks, onOpenTask, onCapture, onNotice }: InboxViewProps) {
  const { now } = useAppServices();
  const [scheduling, setScheduling] = useState<string | null>(null);
  const inbox = tasks.filter((t) => t.status === 'inbox');
  const today = toIsoDate(now());

  return (
    <section className="view" aria-labelledby="inbox-title">
      <header className="view-head">
        <h1 id="inbox-title" className="view-title">
          Inbox <span className="count sela-tabular">{inbox.length}</span>
        </h1>
        <p className="view-sub">Tumpukan tangkapan cepat. Rapikan dengan memberi tenggat.</p>
      </header>
      {inbox.length === 0 ? (
        <div className="empty">
          <p>Inbox bersih. Tangkap ide atau foto papan tulis kapan saja.</p>
          <TouchButton variant="primary" onClick={onCapture}>
            Tangkap cepat
          </TouchButton>
        </div>
      ) : (
        <ul className="task-list">
          {inbox.map((task) => (
            <li key={task.id}>
              <TaskCard
                task={task}
                todayIso={today}
                onOpen={onOpenTask}
                action={
                  <TouchButton
                    variant="glass"
                    aria-expanded={scheduling === task.id}
                    onClick={() => setScheduling(scheduling === task.id ? null : task.id)}
                  >
                    <IconCalendar /> Atur tenggat
                  </TouchButton>
                }
              />
              {scheduling === task.id && (
                <ScheduleInline task={task} onDone={() => setScheduling(null)} onNotice={onNotice} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
