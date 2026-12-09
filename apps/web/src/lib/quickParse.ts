import { LIMITS, type TaskPriority } from '@sela/contracts';
import { addDays, toIsoDate } from './dates';

/**
 * Parser ringan 1 baris untuk Quick-Capture di M1.
 *
 * Catatan: parser lengkap (Smart Indonesian Parser) milik `@sela/core` (#17).
 * Di M1 `apps/web` dilarang meng-import `@sela/core`, jadi parser kecil ini
 * hanya mengenali sintaks petunjuk: `#Matkul`, `!tinggi|!sedang|!rendah`,
 * `hari ini|besok|lusa|<nama hari>|dd/mm|YYYY-MM-DD`, dan jam `HH:mm`/`HH.mm`.
 * Pada M2 (#19) fungsi ini diganti adapter Live Core.
 */
export interface QuickParseResult {
  title: string;
  course: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
}

const DAY_INDEX: Record<string, number> = {
  minggu: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  "jum'at": 5,
  sabtu: 6
};

const PRIORITY_WORD: Record<string, TaskPriority> = {
  tinggi: 'high',
  penting: 'high',
  urgent: 'high',
  sedang: 'medium',
  rendah: 'low',
  santai: 'low'
};

export function parseQuickInput(raw: string, now: Date): QuickParseResult {
  let text = ` ${raw.trim()} `;
  const today = toIsoDate(now);
  let course = '';
  let priority: TaskPriority = 'medium';
  let dueDate: string | null = null;
  let dueTime: string | null = null;

  text = text.replace(/\s#([\p{L}\p{N}_-]+)/gu, (_m, tag: string) => {
    if (!course) course = tag.replace(/[_-]/g, ' ');
    return ' ';
  });

  text = text.replace(/\s!([a-z]+)/giu, (match, word: string) => {
    const mapped = PRIORITY_WORD[word.toLowerCase()];
    if (!mapped) return match;
    priority = mapped;
    return ' ';
  });

  text = text.replace(/\s(?:jam\s)?([01]?\d|2[0-3])[:.]([0-5]\d)(?=\s)/giu, (_m, h: string, mi: string) => {
    if (!dueTime) dueTime = `${h.padStart(2, '0')}:${mi}`;
    return ' ';
  });

  text = text.replace(/\s(\d{4})-(\d{2})-(\d{2})(?=\s)/gu, (_m, y: string, mo: string, d: string) => {
    if (!dueDate) dueDate = `${y}-${mo}-${d}`;
    return ' ';
  });

  text = text.replace(/\s(\d{1,2})\/(\d{1,2})(?=\s)/gu, (_m, d: string, mo: string) => {
    if (!dueDate) {
      let year = now.getFullYear();
      const candidate = `${year}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
      if (candidate < today) year += 1;
      dueDate = `${year}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return ' ';
  });

  text = text.replace(/\s(?:(?:dikumpul|deadline|tenggat|sampai)\s)?(hari ini|besok|lusa)(?=\s)/giu, (_m, word: string) => {
    if (!dueDate) {
      const w = word.toLowerCase();
      dueDate = w === 'hari ini' ? today : addDays(today, w === 'besok' ? 1 : 2);
    }
    return ' ';
  });

  text = text.replace(
    /\s(?:(?:dikumpul|deadline|tenggat|sampai)\s)?(minggu|senin|selasa|rabu|kamis|jum'?at|sabtu)(?=\s)/giu,
    (_m, word: string) => {
      if (!dueDate) {
        const target = DAY_INDEX[word.toLowerCase()] ?? 0;
        let delta = (target - now.getDay() + 7) % 7;
        if (delta === 0) delta = 7;
        dueDate = addDays(today, delta);
      }
      return ' ';
    }
  );

  text = text.replace(/\s(?:dikumpul|deadline|tenggat)(?=\s)/giu, ' ');

  const title = text.replace(/\s+/g, ' ').trim().slice(0, LIMITS.TITLE_MAX);

  return {
    title,
    course: course.slice(0, LIMITS.COURSE_MAX),
    dueDate,
    dueTime: dueDate ? (dueTime ?? LIMITS.DEFAULT_DUE_TIME) : dueTime,
    priority
  };
}
