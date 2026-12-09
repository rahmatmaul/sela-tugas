import { GlassCard } from '@sela/ui';
import type { Task } from '@sela/contracts';
import { computeRadar, crashWarningText, RADAR_DAYS } from '../lib/radar';
import { formatDayLabel, parseIsoDate, weekdayShort } from '../lib/dates';
import { IconWarning } from './icons';

export interface DeadlineRadarProps {
  tasks: Task[];
  now: Date;
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
}

/**
 * Radar Penumpukan 14 Hari (Issue #15): grafik kepadatan tugas aktif harian.
 * Hari dengan >= 3 tugas aktif disorot + banner Crash Warning.
 */
export function DeadlineRadar({ tasks, now, selectedDate, onSelectDate }: DeadlineRadarProps) {
  const radar = computeRadar(tasks, now);
  const scale = Math.max(radar.maxCount, 3);
  const firstCrash = radar.crashDays[0];

  return (
    <GlassCard variant="elevated" className="radar" aria-labelledby="radar-title">
      <div className="radar-head">
        <h2 id="radar-title" className="section-title">
          Radar {RADAR_DAYS} hari
        </h2>
        <span className="hint sela-tabular">{radar.totalActive} tugas aktif</span>
      </div>

      {firstCrash ? (
        <div className="crash-warning" role="alert" data-testid="crash-warning">
          <IconWarning />
          <div>
            <strong>{crashWarningText(firstCrash)}</strong>
            {radar.crashDays.length > 1 && (
              <span className="crash-more">
                {' '}
                +{radar.crashDays.length - 1} hari padat lain
              </span>
            )}
          </div>
          <button type="button" className="link-btn" onClick={() => onSelectDate(firstCrash.date)}>
            Lihat
          </button>
        </div>
      ) : radar.totalActive === 0 ? (
        <p className="radar-empty" data-testid="radar-empty">
          14 hari ke depan masih lega. Tambah tugas bertenggat agar radar mulai membaca kepadatan.
        </p>
      ) : (
        <p className="hint">Tidak ada hari padat. Pertahankan ritme cicilan.</p>
      )}

      <ol className="radar-bars" aria-label="Kepadatan tugas per hari">
        {radar.days.map((day, index) => {
          const pressed = selectedDate === day.date;
          const height = day.count === 0 ? 4 : Math.round((day.count / scale) * 100);
          const date = parseIsoDate(day.date);
          return (
            <li key={day.date}>
              <button
                type="button"
                className={`radar-day${day.crash ? ' is-crash' : ''}${pressed ? ' is-selected' : ''}${index === 0 ? ' is-today' : ''}`}
                aria-pressed={pressed}
                aria-label={`${formatDayLabel(day.date)}: ${day.count} tugas${day.crash ? ', padat' : ''}`}
                data-date={day.date}
                onClick={() => onSelectDate(pressed ? null : day.date)}
              >
                <span className="radar-count sela-tabular">{day.count > 0 ? day.count : ''}</span>
                <span className="radar-track">
                  <span className="radar-fill" style={{ height: `${height}%` }} />
                </span>
                <span className="radar-label">
                  <span>{index === 0 ? 'Hari' : weekdayShort(day.date)}</span>
                  <span className="sela-tabular">{index === 0 ? 'ini' : date.getDate()}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {selectedDate && (
        <div className="radar-filter">
          <span>
            Filter: <strong>{formatDayLabel(selectedDate)}</strong>
          </span>
          <button type="button" className="link-btn" onClick={() => onSelectDate(null)}>
            Hapus filter
          </button>
        </div>
      )}
    </GlassCard>
  );
}
