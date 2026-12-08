import { describe, it, expect } from 'vitest';
import { LIMITS } from '@sela/contracts';
import { parseIndonesianTaskInput } from '../src/parser/idTaskParser';

describe('parseIndonesianTaskInput', () => {
  // 2026-12-08 is a Tuesday (Selasa)
  const now = new Date(2026, 11, 8, 10, 0, 0);

  it('parses full Indonesian task input with course, weekday, time, priority, and duration', () => {
    const result = parseIndonesianTaskInput(
      'Makalah IMK dikumpul Jumat 23:59 #IMK !tinggi ~45m',
      now
    );

    expect(result).toEqual({
      title: 'Makalah IMK',
      course: 'IMK',
      dueDate: '2026-12-11',
      dueTime: '23:59',
      priority: 'high',
      estimatedMinutes: 45,
      status: 'active'
    });
  });

  it('does not mistake standalone numbers like "Tugas 2" for time or date', () => {
    const result = parseIndonesianTaskInput(
      'Tugas 2 Basis Data kumpul jumat jam 18.30 #Basdat',
      now
    );

    expect(result).toEqual({
      title: 'Tugas 2 Basis Data',
      course: 'Basdat',
      dueDate: '2026-12-11',
      dueTime: '18:30',
      priority: 'medium',
      estimatedMinutes: LIMITS.DEFAULT_ESTIMATED_MINUTES,
      status: 'active'
    });
  });

  it('falls back safely to inbox when no date is present', () => {
    const result = parseIndonesianTaskInput('Baca ulang modul Bab 3 #Jarkom !rendah', now);

    expect(result).toEqual({
      title: 'Baca ulang modul Bab 3',
      course: 'Jarkom',
      dueDate: null,
      dueTime: null,
      priority: 'low',
      estimatedMinutes: LIMITS.DEFAULT_ESTIMATED_MINUTES,
      status: 'inbox'
    });
  });

  it('parses relative keywords: hari ini, besok, lusa', () => {
    expect(parseIndonesianTaskInput('Kuis hari ini', now).dueDate).toBe('2026-12-08');
    expect(parseIndonesianTaskInput('Kuis besok', now).dueDate).toBe('2026-12-09');
    expect(parseIndonesianTaskInput('Kuis lusa', now).dueDate).toBe('2026-12-10');
  });

  it('parses DD/MM and Indonesian month names like "15 Des"', () => {
    const slash = parseIndonesianTaskInput('Presentasi 15/12 jam 9 #RPL', now);
    expect(slash.dueDate).toBe('2026-12-15');
    expect(slash.dueTime).toBe('09:00');
    expect(slash.title).toBe('Presentasi');

    const named = parseIndonesianTaskInput('Ujian 15 Des 14.00', now);
    expect(named.dueDate).toBe('2026-12-15');
    expect(named.dueTime).toBe('14:00');
    expect(named.title).toBe('Ujian');
  });

  it('parses hour durations (~1j, ~1.5j) and !urgent / !sedang', () => {
    const oneHour = parseIndonesianTaskInput('Lab ~1j !urgent besok', now);
    expect(oneHour.estimatedMinutes).toBe(60);
    expect(oneHour.priority).toBe('high');

    const oneHalfHour = parseIndonesianTaskInput('Review ~1.5j !sedang besok', now);
    expect(oneHalfHour.estimatedMinutes).toBe(90);
    expect(oneHalfHour.priority).toBe('medium');
  });

  it('handles year rollover for relative dates and past DD/MM dates', () => {
    const dec30 = new Date(2026, 11, 30, 9, 0, 0);
    expect(parseIndonesianTaskInput('Laporan lusa', dec30).dueDate).toBe('2027-01-01');

    const dec20 = new Date(2026, 11, 20, 9, 0, 0);
    expect(parseIndonesianTaskInput('KRS 15 Jan', dec20).dueDate).toBe('2027-01-15');
  });

  it('handles leap year 29/02 properly and rejects invalid 29/02 in non-leap year', () => {
    const leapNow = new Date(2024, 0, 15, 9, 0, 0);
    expect(parseIndonesianTaskInput('Submit 29/02', leapNow).dueDate).toBe('2024-02-29');

    const nonLeapNow = new Date(2026, 0, 15, 9, 0, 0);
    const invalid = parseIndonesianTaskInput('Submit 29/02', nonLeapNow);
    expect(invalid.dueDate).toBeNull();
    expect(invalid.status).toBe('inbox');
  });

  it('uses default inbox title when input is empty or only metadata', () => {
    const empty = parseIndonesianTaskInput('   ', now);
    expect(empty.title).toBe(LIMITS.DEFAULT_INBOX_TITLE);
    expect(empty.status).toBe('inbox');
  });
});
