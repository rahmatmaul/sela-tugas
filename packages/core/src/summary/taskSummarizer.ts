import { LIMITS, type TaskPriority } from '@sela/contracts';
import { parseIndonesianTaskInput } from '../parser/idTaskParser';

export interface SummarizedSubtask {
  title: string;
  estimatedMinutes: number;
  done: false;
  position: number;
}

export interface TaskSummaryResult {
  title: string;
  course: string;
  description: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  status: 'inbox' | 'active';
  estimatedMinutes: number;
  subtasks: SummarizedSubtask[];
  requirements: string[];
  summaryHighlights: string[];
}

export interface SummarizeOptions {
  now?: Date;
  sourceName?: string;
}

const MONTHS_ID: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  pebruari: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agt: 8,
  ags: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  nopember: 11,
  desember: 12,
  des: 12,
  dec: 12
};

const GREETING_LINE_RE =
  /^(?:ass?alam\w*|wa'?alaikumsalam\w*|selamat\s+(?:pagi|siang|sore|malam)|halo\b|hai\b|dear\b|kepada\s+yth|mohon\s+perhatian|terima\s+kasih|makasih|thanks?\b|wassalam\w*|salam\b|regards\b|semangat\b)/i;

const REQUIREMENT_RE =
  /\b(pdf|docx?|word|ppt|pptx|zip|rar|format|halaman|kata|font|spasi|kelompok|individu|mandiri|upload|unggah|kumpul(?:kan)?\s+(?:di|ke|lewat|via)|classroom|gcr|lms|e-?learning|email|nim|nama\s+file|maksimal|minimal)\b/i;

const URGENT_RE = /\b(uas|uts|wajib|urgent|penting|segera|presentasi|sidang|final|harus\s+dikumpulkan)\b/i;

const ACTION_VERB_RE =
  /^(?:buat(?:lah)?|susun(?:lah)?|analisis|analisa|kerjakan|jelaskan|tulis(?:kan)?|cari|bandingkan|rancang|implementasi(?:kan)?|uji|presentasi(?:kan)?|kumpul(?:kan)?|unggah|upload|revisi|ringkas|baca|pelajari|lengkapi|siapkan)\b/i;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, month: number, day: number): string | null {
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function stripNoise(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Buang prefix forward/copy WhatsApp: [14:22, 22/12/2026] Pak Budi: atau 22/12/26 14.22 - Nama:
    .replace(/^\s*\[\d{1,2}[:.]\d{2}(?:,\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)?\]\s*[^:\n]{1,40}:\s*/gm, '')
    .replace(/^\s*\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}[:.]\d{2}\s*-\s*[^:\n]{1,40}:\s*/gm, '')
    // Buang penanda markdown tebal/miring dari chat WA (*teks*, _teks_, ~teks~)
    .replace(/(^|\s)[*_]([^*_\n]{2,120})[*_](?=\s|[.,:;!?]|$)/g, '$1$2')
    // Buang emoji simbol dekoratif berlebihan sambil menjaga huruf, angka, dan tanda baca
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function findFirstExplicitDate(text: string, now: Date): string | null {
  // 1. ISO YYYY-MM-DD
  const iso = text.match(/\b(20\d{2})-([01]?\d)-([0-3]?\d)\b/);
  if (iso) {
    const valid = toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (valid) return valid;
  }

  // 2. DD Bulan [YYYY] (contoh: "25 Desember 2026", "28 Des")
  const monthNames = Object.keys(MONTHS_ID).join('|');
  const named = text.match(new RegExp(`\\b([0-3]?\\d)\\s+(${monthNames})(?:\\s+(20\\d{2}))?\\b`, 'i'));
  if (named) {
    const day = Number(named[1]);
    const month = MONTHS_ID[named[2]!.toLowerCase()]!;
    let year = named[3] ? Number(named[3]) : now.getFullYear();
    if (!named[3]) {
      const candidate = new Date(year, month - 1, day);
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (candidate.getTime() < todayStart.getTime() - 7 * 86_400_000) {
        year += 1;
      }
    }
    const valid = toIsoDate(year, month, day);
    if (valid) return valid;
  }

  // 3. DD/MM/YYYY atau DD-MM-YYYY
  const dmy = text.match(/\b([0-3]?\d)[/-]([01]?\d)[/-](20\d{2}|\d{2})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const rawYear = Number(dmy[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const valid = toIsoDate(year, month, day);
    if (valid) return valid;
  }

  return null;
}

function extractExplicitDate(text: string, now: Date): string | null {
  // Prioritaskan tanggal yang muncul tepat setelah kata kunci tenggat agar tidak tertukar tanggal pertemuan
  const cueRe =
    /\b(?:deadline|tenggat|batas(?:\s+akhir)?|paling\s+lambat|maks(?:imal)?|sebelum|dikumpul\w*|kumpul\w*|due)\b/gi;
  let cue: RegExpExecArray | null;
  while ((cue = cueRe.exec(text)) !== null) {
    const windowSlice = text.slice(cue.index, cue.index + 96);
    const hit = findFirstExplicitDate(windowSlice, now);
    if (hit) return hit;
  }
  return findFirstExplicitDate(text, now);
}

function findFirstExplicitTime(text: string): string | null {
  // 1. Format titik dua pasti jam: 23:59, 08:30 (abaikan rasio/versi dengan titik di sekitarnya)
  const colonTime = text.match(/(?:^|[\s(,])(?:jam|pukul|pkl\.?)?\s*([01]?\d|2[0-3]):([0-5]\d)(?:\s*(?:wib|wita|wit))?(?=$|[\s.,;)\n])/i);
  if (colonTime) {
    return `${pad2(Number(colonTime[1]))}:${colonTime[2]}`;
  }

  // 2. Format titik (18.00 / 21.30) HANYA valid bila didahului jam/pukul/pkl atau diikuti WIB/WITA/WIT
  // sehingga angka seperti "Bab 2.15", "v2.05", atau "Rp 15.000" tidak pernah salah terbaca sebagai jam.
  const dotWithPrefix = text.match(/\b(?:jam|pukul|pkl\.?)\s*([01]?\d|2[0-3])\.([0-5]\d)(?=$|[\s,;)\n])/i);
  if (dotWithPrefix) {
    return `${pad2(Number(dotWithPrefix[1]))}:${dotWithPrefix[2]}`;
  }
  const dotWithZone = text.match(/\b([01]?\d|2[0-3])\.([0-5]\d)\s*(?:wib|wita|wit)\b/i);
  if (dotWithZone) {
    return `${pad2(Number(dotWithZone[1]))}:${dotWithZone[2]}`;
  }

  // 3. Format lisan: "jam 9 malam", "pukul 8 pagi", "jam 12 siang", "jam 12 malam"
  const spoken = text.match(/\b(?:jam|pukul|pkl\.?)\s*([01]?\d|2[0-3])(?:\s*(pagi|siang|sore|malam))?\b/i);
  if (spoken) {
    let hour = Number(spoken[1]);
    const period = spoken[2]?.toLowerCase();
    if (period === 'malam' && hour === 12) {
      return '23:59';
    }
    if ((period === 'sore' || period === 'malam') && hour >= 1 && hour <= 11) {
      hour += 12;
    } else if (period === 'siang' && hour >= 1 && hour <= 4) {
      hour += 12;
    }
    if (hour >= 0 && hour <= 23) {
      return `${pad2(hour)}:00`;
    }
  }
  return null;
}

function extractExplicitTime(text: string): string | null {
  const cueRe =
    /\b(?:deadline|tenggat|batas(?:\s+akhir)?|paling\s+lambat|maks(?:imal)?|sebelum|dikumpul\w*|kumpul\w*|due)\b/gi;
  let cue: RegExpExecArray | null;
  while ((cue = cueRe.exec(text)) !== null) {
    const windowSlice = text.slice(cue.index, cue.index + 96);
    const hit = findFirstExplicitTime(windowSlice);
    if (hit) return hit;
  }
  return findFirstExplicitTime(text);
}

function extractCourse(text: string, fallbackCourse: string): string {
  if (fallbackCourse) return fallbackCourse.slice(0, LIMITS.COURSE_MAX);

  const cleanCourse = (raw: string) =>
    raw
      .replace(/\s*\([^)]*(?:deadline|tenggat|batas|pertemuan|minggu|kumpul|20\d{2})[^)]*\)/gi, '')
      .replace(/\s+(?:deadline|tenggat|batas)\b.*$/i, '')
      .trim()
      .slice(0, LIMITS.COURSE_MAX);

  const labeled = text.match(
    /(?:^|\n)\s*(?:mata\s+kuliah|matkul|mk|course|kelas)\s*[:\-]\s*([^\n,;]{2,90})/i
  );
  if (labeled) {
    return cleanCourse(labeled[1]!);
  }

  const inline = text.match(/\b(?:matkul|mata\s+kuliah|mk)\s+([A-Za-z0-9 &/.-]{2,48})(?=[,.\n(]|$)/i);
  if (inline) {
    return cleanCourse(inline[1]!);
  }

  return '';
}

function estimateStepMinutes(stepText: string): number {
  const lower = stepText.toLowerCase();
  if (/\b(makalah|laporan|bab|implementasi|coding|aplikasi|desain|prototype|video)\b/.test(lower)) {
    return 35;
  }
  if (/\b(analisis|analisa|diagram|erd|flowchart|slide|presentasi|tabel|wawancara)\b/.test(lower)) {
    return 25;
  }
  if (/\b(kumpul|unggah|upload|kirim|export|ekspor|cek|rapikan|format|cover|daftar\s+pustaka)\b/.test(lower)) {
    return 10;
  }
  return 20;
}

function cleanStepTitle(line: string): string {
  return line
    .replace(/^\s*(?:\d+[.)]|[a-z][.)]|[-*•–—])\s+/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[;,.]+$/, '')
    .trim()
    .slice(0, LIMITS.TITLE_MAX);
}

function extractSubtasks(lines: string[], cleanedBody: string): SummarizedSubtask[] {
  const seen = new Set<string>();
  const collected: SummarizedSubtask[] = [];

  const pushStep = (rawLine: string) => {
    const title = cleanStepTitle(rawLine);
    if (title.length < 4) return;
    if (/^(?:deadline|tenggat|batas|mata\s+kuliah|matkul|mk|link|http)/i.test(title)) return;
    const key = title.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    collected.push({
      title,
      estimatedMinutes: estimateStepMinutes(title),
      done: false,
      position: collected.length
    });
  };

  // 1. Poin bernomor / bullet eksplisit
  for (const line of lines) {
    if (/^\s*(?:\d+[.)]|[a-z][.)]|[-*•–—])\s+\S/i.test(line)) {
      pushStep(line);
      if (collected.length >= 6) break;
    }
  }

  // 2. Jika belum ada poin, ekstrak kalimat aksi dari paragraf panjang
  if (collected.length === 0) {
    const sentences = cleanedBody
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 10 && !GREETING_LINE_RE.test(s));

    for (const sentence of sentences) {
      if (ACTION_VERB_RE.test(sentence)) {
        pushStep(sentence);
        if (collected.length >= 4) break;
      }
    }
  }

  return collected;
}

function extractRequirements(lines: string[]): string[] {
  const reqs: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const clean = cleanStepTitle(line);
    if (clean.length < 6) continue;
    if (REQUIREMENT_RE.test(clean)) {
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        reqs.push(clean);
      }
      if (reqs.length >= 4) break;
    }
  }
  return reqs;
}

function extractCleanTitle(
  lines: string[],
  parsedTitle: string,
  sourceName?: string
): string {
  // 1. Label eksplisit: "Tugas:", "Judul:", "Topik:"
  for (const line of lines) {
    const m = line.match(/^(?:judul|topik|tugas(?:\s+\d+)?|materi)\s*[:\-]\s*(.+)$/i);
    if (m && m[1]!.trim().length >= 3) {
      return m[1]!.trim().slice(0, LIMITS.TITLE_MAX);
    }
  }

  // 2. Jika input pendek (1 baris), pakai hasil parser bahasa Indonesia
  if (lines.length <= 1 && parsedTitle && parsedTitle !== LIMITS.DEFAULT_INBOX_TITLE) {
    return parsedTitle.slice(0, LIMITS.TITLE_MAX);
  }

  // 3. Cari baris konten utama pertama yang bukan salam / metadata / bullet
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length < 4) continue;
    if (GREETING_LINE_RE.test(trimmed)) continue;
    if (/^(?:mata\s+kuliah|matkul|mk|deadline|tenggat|batas|format|link|http)/i.test(trimmed)) continue;
    if (/^(?:\d+[.)]|[a-z][.)]|[-*•–—])\s+/.test(trimmed)) continue;

    const firstSentence = trimmed.split(/(?<=[.!?])\s+/)[0] ?? trimmed;
    const stripped = firstSentence
      .replace(/#[A-Za-z0-9_-]+/g, '')
      .replace(/!(?:tinggi|sedang|rendah|high|medium|low)/gi, '')
      .replace(/~\d+\s*(?:m|menit|j|jam)\b/gi, '')
      .replace(/\s+/g, ' ')
      .replace(/[.:;,-]+$/, '')
      .trim();
    if (stripped.length >= 4) {
      return stripped.slice(0, LIMITS.TITLE_MAX);
    }
  }

  if (parsedTitle && parsedTitle !== LIMITS.DEFAULT_INBOX_TITLE) {
    return parsedTitle.slice(0, LIMITS.TITLE_MAX);
  }

  if (sourceName) {
    const stem = sourceName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    if (stem.length >= 2) return stem.slice(0, LIMITS.TITLE_MAX);
  }

  return LIMITS.DEFAULT_INBOX_TITLE;
}

function buildStructuredDescription(
  title: string,
  lines: string[],
  requirements: string[],
  sourceName?: string
): { description: string; highlights: string[] } {
  const highlights: string[] = [];
  const seen = new Set<string>([title.toLowerCase()]);

  for (const line of lines) {
    const trimmed = cleanStepTitle(line);
    if (trimmed.length < 8) continue;
    if (GREETING_LINE_RE.test(trimmed)) continue;
    if (/^(?:mata\s+kuliah|matkul|mk)\s*[:\-]/i.test(trimmed)) continue;
    if (seen.has(trimmed.toLowerCase())) continue;
    if (requirements.some((r) => r.toLowerCase() === trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    highlights.push(trimmed);
    if (highlights.length >= 3) break;
  }

  const sections: string[] = [];
  if (highlights.length > 0) {
    sections.push(`Ringkasan Inti:\n${highlights.map((h) => `- ${h}`).join('\n')}`);
  } else if (title !== LIMITS.DEFAULT_INBOX_TITLE) {
    sections.push(`Ringkasan Inti:\n- ${title}`);
  }

  if (requirements.length > 0) {
    sections.push(`Ketentuan & Format:\n${requirements.map((r) => `- ${r}`).join('\n')}`);
  }

  if (sourceName) {
    sections.push(`Sumber Dokumen: ${sourceName}`);
  }

  const description = sections.join('\n\n').slice(0, LIMITS.DESCRIPTION_MAX);
  return { description, highlights };
}

/**
 * Mesin Auto-Summary & Pembersih Tugas Lokal Bahasa Indonesia (100% offline, <10ms).
 * Mengubah teks chat WA yang berantakan, hasil dikte, atau teks hasil ekstrak
 * PDF/Word (.docx) menjadi judul singkat, ringkasan terstruktur, tenggat, dan checklist sub-tugas.
 */
export function summarizeTaskMaterial(
  rawInput: string,
  options: SummarizeOptions = {}
): TaskSummaryResult {
  const now = options.now ?? new Date();
  const cleaned = stripNoise(rawInput);
  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !GREETING_LINE_RE.test(l));

  // Jalankan parser 1-baris di teks yang sudah dibersihkan untuk memanfaatkan aturan hari/prioritas/estimasi
  const singleLineProbe = lines.join(' ').slice(0, 600);
  const baseParsed = parseIndonesianTaskInput(singleLineProbe, now);

  const explicitDate = extractExplicitDate(cleaned, now);
  const explicitTime = extractExplicitTime(cleaned);
  const dueDate = explicitDate ?? baseParsed.dueDate;
  const dueTime = dueDate ? (explicitTime ?? baseParsed.dueTime ?? LIMITS.DEFAULT_DUE_TIME) : null;

  const course = extractCourse(cleaned, baseParsed.course);
  const subtasks = extractSubtasks(lines, cleaned);
  const requirements = extractRequirements(lines);
  const title = extractCleanTitle(lines, baseParsed.title, options.sourceName);
  const { description, highlights } = buildStructuredDescription(
    title,
    lines,
    requirements,
    options.sourceName
  );

  // Prioritas: hormati tag eksplisit, atau naikkan otomatis bila mendesak / tenggat <= 2 hari
  let priority: TaskPriority = baseParsed.priority;
  const hasExplicitPriority = /!(?:tinggi|sedang|rendah|high|medium|low)\b/i.test(cleaned);
  if (!hasExplicitPriority) {
    let soon = false;
    if (dueDate) {
      const dueMs = Date.parse(`${dueDate}T23:59:59`);
      const diffDays = (dueMs - now.getTime()) / 86_400_000;
      if (diffDays <= 2) soon = true;
    }
    if (URGENT_RE.test(cleaned) || soon) {
      priority = 'high';
    }
  }

  // Estimasi menit: hormati ~XXm eksplisit, else jumlahkan estimasi sub-tugas
  const hasExplicitDuration = /~\d+\s*(?:m|menit|j|jam)\b/i.test(cleaned);
  const subtaskMinutesSum = subtasks.reduce((acc, s) => acc + s.estimatedMinutes, 0);
  const estimatedMinutes = hasExplicitDuration
    ? baseParsed.estimatedMinutes
    : subtaskMinutesSum > 0
      ? Math.max(15, Math.min(240, subtaskMinutesSum))
      : baseParsed.estimatedMinutes;

  return {
    title,
    course,
    description,
    dueDate,
    dueTime,
    priority,
    status: dueDate ? 'active' : 'inbox',
    estimatedMinutes,
    subtasks,
    requirements,
    summaryHighlights: highlights
  };
}
