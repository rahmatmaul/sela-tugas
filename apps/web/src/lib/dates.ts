const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Tanggal kalender lokal (zona perangkat, target Asia/Jakarta) format YYYY-MM-DD. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Selisih hari kalender (b - a). */
export function diffDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function weekdayName(iso: string): string {
  return HARI[parseIsoDate(iso).getDay()]!;
}

export function weekdayShort(iso: string): string {
  return weekdayName(iso).slice(0, 3);
}

/** Contoh: "Kamis 17 Des". */
export function formatDayLabel(iso: string): string {
  const date = parseIsoDate(iso);
  return `${HARI[date.getDay()]} ${date.getDate()} ${BULAN[date.getMonth()]}`;
}

export function formatShortDate(iso: string): string {
  const date = parseIsoDate(iso);
  return `${date.getDate()} ${BULAN[date.getMonth()]}`;
}

export function relativeDueLabel(dueDate: string | null, dueTime: string | null, todayIso: string): string {
  if (!dueDate) return 'Tanpa tenggat';
  const delta = diffDays(todayIso, dueDate);
  const time = dueTime ? ` ${dueTime}` : '';
  if (delta < 0) return `Lewat ${Math.abs(delta)} hari`;
  if (delta === 0) return `Hari ini${time}`;
  if (delta === 1) return `Besok${time}`;
  if (delta === 2) return `Lusa${time}`;
  return `${formatDayLabel(dueDate)}${time}`;
}

export type UrgencyToneName = 'urgent' | 'warning' | 'calm';

export function daysAwayLabel(dateIso: string, todayIso: string): string {
  const delta = diffDays(todayIso, dateIso);
  if (delta < 0) return `lewat ${Math.abs(delta)} hari`;
  if (delta === 0) return 'hari ini';
  if (delta === 1) return 'besok';
  if (delta === 2) return 'lusa';
  return `${delta} hari lagi`;
}

export function urgencyTone(dueDate: string | null, todayIso: string): UrgencyToneName {
  if (!dueDate) return 'calm';
  const delta = diffDays(todayIso, dueDate);
  if (delta <= 1) return 'urgent';
  if (delta <= 3) return 'warning';
  return 'calm';
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
