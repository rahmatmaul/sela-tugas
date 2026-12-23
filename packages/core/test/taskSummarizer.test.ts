import { describe, expect, it } from 'vitest';
import { summarizeTaskMaterial } from '../src/summary/taskSummarizer';

const NOW = new Date(2026, 11, 23, 8, 0, 0); // 23 Des 2026 08:00 lokal

describe('summarizeTaskMaterial (Local Offline Auto-Summary)', () => {
  it('cleans messy WhatsApp lecturer announcement into title, course, deadline, requirements & subtasks', () => {
    const messyWa = `
      [08:15, 23/12/2026] Pak Andi Dosen: Assalamualaikum teman-teman 🙏
      Selamat pagi, mohon perhatian untuk tugas minggu ini ya.
      Mata Kuliah: Interaksi Manusia & Komputer
      Tugas: Evaluasi Heuristik Aplikasi Kampus
      Kerjakan secara berkelompok maksimal 3 orang:
      1. Pilih 1 aplikasi layanan mahasiswa
      2. Analisis 5 prinsip usability Nielsen
      3. Buat tabel temuan bug dan rekomendasi perbaikan
      4. Kumpulkan dalam format PDF maksimal 26 Desember 2026 jam 23:59 WIB di Google Classroom.
      Terima kasih, semangat semuanya!
    `;

    const result = summarizeTaskMaterial(messyWa, { now: NOW });

    expect(result.title).toBe('Evaluasi Heuristik Aplikasi Kampus');
    expect(result.course).toBe('Interaksi Manusia & Komputer');
    expect(result.dueDate).toBe('2026-12-26');
    expect(result.dueTime).toBe('23:59');
    expect(result.status).toBe('active');
    expect(result.subtasks.length).toBe(4);
    expect(result.subtasks[0]?.title).toContain('Pilih 1 aplikasi');
    expect(result.requirements.some((r) => /PDF|Google Classroom/i.test(r))).toBe(true);
    expect(result.description).toContain('Ringkasan Inti:');
    expect(result.description).toContain('Ketentuan & Format:');
    expect(result.description).not.toContain('Assalamualaikum');
  });

  it('extracts action subtasks from unstructured document text and uses filename fallback cleanly', () => {
    const docxText = `
      Buatlah rancangan ERD untuk sistem perpustakaan kampus.
      Jelaskan normalisasi tabel sampai bentuk 3NF.
      Upload file PDF laporan ke LMS paling lambat besok pukul 18.00 WIB.
    `;

    const result = summarizeTaskMaterial(docxText, {
      now: NOW,
      sourceName: 'Tugas_Basis_Data_Pertemuan_9.docx'
    });

    expect(result.dueDate).toBe('2026-12-24');
    expect(result.dueTime).toBe('18:00');
    expect(result.priority).toBe('high'); // tenggat <= 2 hari
    expect(result.subtasks.length).toBeGreaterThanOrEqual(2);
    expect(result.description).toContain('Sumber Dokumen: Tugas_Basis_Data_Pertemuan_9.docx');
  });

  it('keeps undated note safely in inbox without inventing fake deadlines', () => {
    const result = summarizeTaskMaterial('Catat referensi jurnal untuk bab 2 skripsi #Skripsi', {
      now: NOW
    });

    expect(result.status).toBe('inbox');
    expect(result.dueDate).toBeNull();
    expect(result.dueTime).toBeNull();
    expect(result.course).toBe('Skripsi');
    expect(result.title).toContain('Catat referensi jurnal');
  });
});
