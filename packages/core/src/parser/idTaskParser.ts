import { LIMITS, type ParsedTaskInput, type TaskPriority } from '@sela/contracts';

const MONTH_MAP: Record<string, number> = {
  januari: 0,
  jan: 0,
  februari: 1,
  feb: 1,
  maret: 2,
  mar: 2,
  april: 3,
  apr: 3,
  mei: 4,
  juni: 5,
  jun: 5,
  juli: 6,
  jul: 6,
  agustus: 7,
  agu: 7,
  ags: 7,
  september: 8,
  sept: 8,
  sep: 8,
  oktober: 9,
  okt: 9,
  november: 10,
  nov: 10,
  desember: 11,
  des: 11
};

const WEEKDAY_MAP: Record<string, number> = {
  minggu: 0,
  ahad: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  "jum'at": 5,
  sabtu: 6
};

const PRIORITY_MAP: Record<string, TaskPriority> = {
  tinggi: 'high',
  urgent: 'high',
  penting: 'high',
  high: 'high',
  sedang: 'medium',
  normal: 'medium',
  medium: 'medium',
  rendah: 'low',
  santai: 'low',
  low: 'low'
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatCalendarDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function makeValidDate(year: number, monthIndex: number, day: number): Date | null {
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const candidate = new Date(year, monthIndex, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== monthIndex ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return candidate;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function resolveDayMonthYear(
  day: number,
  monthIndex: number,
  explicitYear: number | undefined,
  today: Date
): Date | null {
  if (explicitYear !== undefined) {
    const fullYear = explicitYear < 100 ? 2000 + explicitYear : explicitYear;
    return makeValidDate(fullYear, monthIndex, day);
  }

  const currentYear = today.getFullYear();
  const thisYearDate = makeValidDate(currentYear, monthIndex, day);
  if (thisYearDate && thisYearDate.getTime() >= today.getTime()) {
    return thisYearDate;
  }

  const nextYearDate = makeValidDate(currentYear + 1, monthIndex, day);
  if (nextYearDate && (!thisYearDate || thisYearDate.getTime() < today.getTime())) {
    return nextYearDate;
  }

  return thisYearDate;
}

function cleanDeadlineConnectors(text: string): string {
  return text
    .replace(/(?:^|\s)(?:dikumpulkan|dikumpul|kumpul|deadline|tenggat|maksimal|maks|pada|tanggal|tgl)(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseIndonesianTaskInput(raw: string, now: Date): ParsedTaskInput {
  let working = raw.trim();
  const today = startOfLocalDay(now);

  let course = '';
  working = working.replace(/(?:^|\s)#([A-Za-z0-9_-]{1,100})(?=\s|$)/g, (_, tag: string) => {
    if (!course) {
      course = tag.slice(0, LIMITS.COURSE_MAX);
    }
    return ' ';
  });

  let priority: TaskPriority = 'medium';
  working = working.replace(
    /(?:^|\s)!(tinggi|urgent|penting|high|sedang|normal|medium|rendah|santai|low)(?=\s|$)/gi,
    (_, token: string) => {
      priority = PRIORITY_MAP[token.toLowerCase()] ?? 'medium';
      return ' ';
    }
  );

  let estimatedMinutes: number = LIMITS.DEFAULT_ESTIMATED_MINUTES;
  working = working.replace(
    /(?:^|\s)~(\d+(?:[.,]\d+)?)\s*(menit|min|m|jam|j|h)(?=\s|$)/gi,
    (_, numRaw: string, unit: string) => {
      const value = Number(numRaw.replace(',', '.'));
      const mins = unit.toLowerCase().startsWith('j') || unit.toLowerCase() === 'h'
        ? value * 60
        : value;
      if (Number.isFinite(mins) && mins > 0) {
        estimatedMinutes = Math.max(5, Math.min(1440, Math.round(mins)));
      }
      return ' ';
    }
  );

  let dueTime: string | null = null;
  let hadTimeToken = false;

  // Match explicit "jam 18", "jam 18.30", "pukul 09:15"
  working = working.replace(
    /\b(?:jam|pukul|pkl)\s+([01]?\d|2[0-3])(?:[:.]([0-5]\d))?(?:\s*(?:wib|wita|wit))?\b/gi,
    (full, hRaw: string, mRaw?: string) => {
      if (dueTime !== null) return full;
      const h = Number(hRaw);
      const m = mRaw ? Number(mRaw) : 0;
      dueTime = `${pad2(h)}:${pad2(m)}`;
      hadTimeToken = true;
      return ' ';
    }
  );

  // Match standalone HH:mm or 2-digit HH.mm (rejects chapter numbers like "Bab 2.15", versions "v2.05", and prices "15.000")
  if (dueTime === null) {
    working = working.replace(
      /(^|\s)([01]?\d|2[0-3])(:|\.)([0-5]\d)(?:\s*(wib|wita|wit))?(?=$|[\s.,;)\n])/gi,
      (full, lead: string, hRaw: string, sep: string, mRaw: string, zone: string | undefined, offset: number, src: string) => {
        if (dueTime !== null) return full;
        if (sep === '.') {
          // Reject prices/decimals like 15.000 or 2.150 (trailing digit)
          const afterIdx = offset + full.length;
          if (/\d/.test(src[afterIdx] ?? '')) return full;
          // Single-digit dot numbers (e.g., 2.15, 3.40) only count as time with explicit timezone (WIB/WITA/WIT)
          if (hRaw.length === 1 && !zone) return full;
          // Reject chapter/version/currency prefixes right before the number
          const prefixSlice = src.slice(Math.max(0, offset - 20), offset).trim().toLowerCase();
          if (/\b(?:bab|subbab|pasal|poin|versi|rp\.?|modul|soal|no\.?|nomor|hal\.?|halaman|bagian|tabel|gambar)$/.test(prefixSlice)) {
            return full;
          }
        }
        dueTime = `${pad2(Number(hRaw))}:${pad2(Number(mRaw))}`;
        hadTimeToken = true;
        return lead;
      }
    );
  }

  let dueDate: string | null = null;
  let hadDateToken = false;

  // Relative dates: hari ini, besok, lusa
  working = working.replace(/\b(hari\s+ini|besok|lusa)\b/gi, (full, kw: string) => {
    if (dueDate !== null) return full;
    const lower = kw.toLowerCase().replace(/\s+/g, ' ');
    const offset = lower === 'hari ini' ? 0 : lower === 'besok' ? 1 : 2;
    const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    dueDate = formatCalendarDate(target);
    hadDateToken = true;
    return ' ';
  });

  // Indonesian month name: "15 Des", "15 Desember 2026"
  if (dueDate === null) {
    working = working.replace(
      /\b(\d{1,2})\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agu|ags|september|sept|sep|oktober|okt|november|nov|desember|des)(?:\s+(\d{4}))?\b/gi,
      (full, dRaw: string, mName: string, yRaw?: string) => {
        if (dueDate !== null) return full;
        const monthIndex = MONTH_MAP[mName.toLowerCase()];
        if (monthIndex === undefined) return full;
        const resolved = resolveDayMonthYear(
          Number(dRaw),
          monthIndex,
          yRaw ? Number(yRaw) : undefined,
          today
        );
        if (!resolved) return full;
        dueDate = formatCalendarDate(resolved);
        hadDateToken = true;
        return ' ';
      }
    );
  }

  // Numeric DD/MM or DD/MM/YYYY (or DD-MM)
  if (dueDate === null) {
    working = working.replace(
      /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/g,
      (full, dRaw: string, mRaw: string, yRaw?: string) => {
        if (dueDate !== null) return full;
        const resolved = resolveDayMonthYear(
          Number(dRaw),
          Number(mRaw) - 1,
          yRaw ? Number(yRaw) : undefined,
          today
        );
        if (!resolved) return full;
        dueDate = formatCalendarDate(resolved);
        hadDateToken = true;
        return ' ';
      }
    );
  }

  // Weekday names: senin..minggu
  if (dueDate === null) {
    working = working.replace(
      /\b(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad)\b/gi,
      (full, dayName: string) => {
        if (dueDate !== null) return full;
        const targetWeekday = WEEKDAY_MAP[dayName.toLowerCase()];
        if (targetWeekday === undefined) return full;
        const diff = (targetWeekday - today.getDay() + 7) % 7;
        const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diff);
        dueDate = formatCalendarDate(target);
        hadDateToken = true;
        return ' ';
      }
    );
  }

  let cleanedTitle = hadDateToken || hadTimeToken
    ? cleanDeadlineConnectors(working)
    : working.replace(/\s+/g, ' ').trim();

  const status: 'inbox' | 'active' = dueDate ? 'active' : 'inbox';

  if (!cleanedTitle) {
    cleanedTitle = status === 'inbox'
      ? LIMITS.DEFAULT_INBOX_TITLE
      : raw.trim().slice(0, LIMITS.TITLE_MAX) || LIMITS.DEFAULT_INBOX_TITLE;
  }

  return {
    title: cleanedTitle.slice(0, LIMITS.TITLE_MAX),
    course,
    dueDate,
    dueTime,
    priority,
    estimatedMinutes,
    status
  };
}
