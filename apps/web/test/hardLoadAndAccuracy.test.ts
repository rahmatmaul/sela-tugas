import { describe, expect, it } from 'vitest';
import {
  CreateTaskInputSchema,
  DEFAULT_USER_SETTINGS,
  TaskSchema
} from '@sela/contracts';
import {
  computeScheduledAlarms,
  recommendSelaWork,
  summarizeTaskMaterial
} from '@sela/core';
import { exportBackupJson, exportTasksToIcs, parseBackupJson } from '@sela/export';
import { extractDocxText, extractPdfText } from '../src/lib/documentReader';

const NOW = new Date(2026, 11, 23, 8, 0, 0); // Rabu 23 Des 2026 08:00 lokal

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

async function compressWeb(data: Uint8Array, format: 'deflate' | 'deflate-raw'): Promise<Uint8Array> {
  const stream = new CompressionStream(format);
  const writer = stream.writable.getWriter();
  await writer.write(new Uint8Array(data));
  await writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

async function makeMiniDocx(xmlStr: string): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  const xmlBytes = encoder.encode(xmlStr);
  const compBytes = await compressWeb(xmlBytes, 'deflate-raw');
  const nameBytes = encoder.encode('word/document.xml');

  const lh = new Uint8Array(30 + nameBytes.length);
  const lhv = new DataView(lh.buffer);
  lhv.setUint32(0, 0x04034b50, true);
  lhv.setUint16(4, 20, true);
  lhv.setUint16(6, 0, true);
  lhv.setUint16(8, 8, true); // deflate
  lhv.setUint32(18, compBytes.length, true);
  lhv.setUint32(22, xmlBytes.length, true);
  lhv.setUint16(26, nameBytes.length, true);
  lh.set(nameBytes, 30);

  const cdOffset = lh.length + compBytes.length;
  const cd = new Uint8Array(46 + nameBytes.length);
  const cdv = new DataView(cd.buffer);
  cdv.setUint32(0, 0x02014b50, true);
  cdv.setUint16(4, 20, true);
  cdv.setUint16(6, 20, true);
  cdv.setUint16(10, 8, true); // deflate
  cdv.setUint32(20, compBytes.length, true);
  cdv.setUint32(24, xmlBytes.length, true);
  cdv.setUint16(28, nameBytes.length, true);
  cdv.setUint32(42, 0, true);
  cd.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const eocdv = new DataView(eocd.buffer);
  eocdv.setUint32(0, 0x06054b50, true);
  eocdv.setUint16(8, 1, true);
  eocdv.setUint16(10, 1, true);
  eocdv.setUint32(12, cd.length, true);
  eocdv.setUint32(16, cdOffset, true);

  const full = concatBytes([lh, compBytes, cd, eocd]);
  return toArrayBuffer(full);
}

describe('Hard Test — Adversarial Accuracy & Edge Cases', () => {
  it('never misreads chapter numbers (Bab 2.15), versions (v2.05), or prices (Rp 15.000) as clock times', () => {
    const r1 = summarizeTaskMaterial(
      'Kerjakan soal Bab 2.15 dan Bab 3.40 tentang Normalisasi #Basdat besok',
      { now: NOW }
    );
    expect(r1.dueDate).toBe('2026-12-24');
    expect(r1.dueTime).toBe('23:59');

    const r2 = summarizeTaskMaterial('Beli komponen proyek v2.05 Rp 15.000 #IoT jumat', { now: NOW });
    expect(r2.dueDate).toBe('2026-12-25');
    expect(r2.dueTime).toBe('23:59');
  });

  it('prefers explicit deadline date over meeting/announcement date when multiple dates appear', () => {
    const r = summarizeTaskMaterial(
      'Pertemuan tanggal 23/12/2026 membahas materi baru. Deadline pengumpulan 28/12/2026 jam 21.00 WIB #IMK',
      { now: NOW }
    );
    expect(r.dueDate).toBe('2026-12-28');
    expect(r.dueTime).toBe('21:00');
    expect(r.course).toBe('IMK');
  });

  it('handles casual slang Indonesian WA announcements and spoken noon/midnight times accurately', () => {
    const slang = summarizeTaskMaterial(
      'eh guys kata pak budi tugas jarkom bikin topologi vlan sama laporan dikumpul kamis jam 9 malam ke gcr jangan telat!!',
      { now: NOW }
    );
    expect(slang.dueDate).toBe('2026-12-24');
    expect(slang.dueTime).toBe('21:00');
    expect(CreateTaskInputSchema.safeParse(slang).success).toBe(true);

    const noon = summarizeTaskMaterial('Kumpul revisi proposal besok jam 12 siang #Skripsi', { now: NOW });
    expect(noon.dueDate).toBe('2026-12-24');
    expect(noon.dueTime).toBe('12:00');

    const midnight = summarizeTaskMaterial('Upload laporan praktikum besok jam 12 malam #Basdat', {
      now: NOW
    });
    expect(midnight.dueDate).toBe('2026-12-24');
    expect(midnight.dueTime).toBe('23:59');
  });

  it('rejects impossible leap dates and handles Dec 31 -> Jan 1 year rollover cleanly', () => {
    const invalid = summarizeTaskMaterial('Tugas uji tanggal 29 Februari 2026 #QA', { now: NOW });
    expect(invalid.dueDate).toBeNull();
    expect(invalid.status).toBe('inbox');

    const rollover = summarizeTaskMaterial('Submit refleksi akhir semester besok 18:00 #PPL', {
      now: new Date(2026, 11, 31, 10, 0, 0)
    });
    expect(rollover.dueDate).toBe('2027-01-01');
    expect(rollover.dueTime).toBe('18:00');
  });

  it('keeps course extraction clean without swallowing trailing deadline parentheses', () => {
    const r = summarizeTaskMaterial(
      'Mata Kuliah: Pemrograman Mobile (Deadline 29 Desember 2026)\nTugas: Build APK Release\n1. Fix WebView\n2. Uji di HP',
      { now: NOW }
    );
    expect(r.course).toBe('Pemrograman Mobile');
    expect(r.dueDate).toBe('2026-12-29');
    expect(r.subtasks).toHaveLength(2);
  });

  it('survives 50 KB mega-text, emoji-only garbage, and XSS/SQL payloads while staying 100% Zod-valid & deterministic', () => {
    const adversarial = [
      'Assalamualaikum\nMata Kuliah: Algoritma\nTugas: Analisis Kompleksitas\n1. Hitung Big-O\n2. Bandingkan merge sort\n' +
        'Catatan panjang berulang. '.repeat(2500),
      '🔥🔥🎉   \n\n  [09:00, 23/12/2026] Admin:   ',
      '<script>alert(1)</script> DROP TABLE tasks; -- besok 20:00 #Keamanan',
      '',
      '   \n\t\n   ',
      'a'.repeat(400)
    ];

    for (const sample of adversarial) {
      const first = summarizeTaskMaterial(sample, { now: NOW });
      const second = summarizeTaskMaterial(sample, { now: NOW });
      expect(second).toEqual(first);
      expect(CreateTaskInputSchema.safeParse(first).success).toBe(true);
      expect(first.title.length).toBeLessThanOrEqual(140);
      expect(first.course.length).toBeLessThanOrEqual(100);
      expect(first.description.length).toBeLessThanOrEqual(5000);
    }
  });
});

describe('Hard Test — Real Binary DOCX & Compressed PDF Extraction', () => {
  it('extracts coherent lines from FlateDecode-compressed PDF with fragmented Tj operators', async () => {
    const encoder = new TextEncoder();
    const rawPdfStream =
      'BT\n/F1 12 Tf\n72 720 Td\n(Tugas: ) Tj (Makalah ) Tj (Keamanan ) Tj (Jaringan) Tj\n0 -18 Td\n(1. ) Tj (Analisis ) Tj (TLS ) Tj (1.3) Tj\n0 -18 Td\n(2. ) Tj (Kumpul ) Tj (PDF ) Tj (27 Desember 2026 ) Tj (jam 23:59) Tj\nET';
    const compressed = await compressWeb(encoder.encode(rawPdfStream), 'deflate');
    const pdfBytes = concatBytes([
      encoder.encode(`%PDF-1.4\n1 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`),
      compressed,
      encoder.encode('\nendstream\nendobj\n%%EOF')
    ]);
    const extracted = await extractPdfText(toArrayBuffer(pdfBytes));

    expect(extracted).toContain('Makalah Keamanan Jaringan');
    const summary = summarizeTaskMaterial(extracted, { now: NOW, sourceName: 'Soal_Jarkom.pdf' });
    expect(summary.title).toContain('Makalah Keamanan Jaringan');
    expect(summary.dueDate).toBe('2026-12-27');
    expect(summary.dueTime).toBe('23:59');
    expect(summary.subtasks).toHaveLength(2);
  });

  it('extracts compressed Deflate Word .docx with split XML runs & entities cleanly without crashing on corrupt input', async () => {
    const docxXml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
      <w:p><w:r><w:t>Mata Kuliah: Rekayasa Perangkat Lunak</w:t></w:r></w:p>
      <w:p><w:r><w:t>Tugas: </w:t></w:r><w:r><w:t>Pengujian Black-Box &amp; Usability</w:t></w:r></w:p>
      <w:p><w:r><w:t>1. Susun 10 test case fungsional</w:t></w:r></w:p>
      <w:p><w:r><w:t>2. Uji dengan 5 mahasiswa luar tim</w:t></w:r></w:p>
      <w:p><w:r><w:t>Deadline 30 Desember 2026 jam 20:00 WIB dalam format PDF.</w:t></w:r></w:p>
    </w:body></w:document>`;
    const extracted = await extractDocxText(await makeMiniDocx(docxXml));
    const summary = summarizeTaskMaterial(extracted, { now: NOW, sourceName: 'Tugas_RPL.docx' });

    expect(summary.title).toBe('Pengujian Black-Box & Usability');
    expect(summary.course).toBe('Rekayasa Perangkat Lunak');
    expect(summary.dueDate).toBe('2026-12-30');
    expect(summary.dueTime).toBe('20:00');
    expect(summary.subtasks).toHaveLength(2);

    // Corrupted bytes must never throw
    const garbage = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0xff, 0x00, 0x99]).buffer;
    expect(await extractDocxText(garbage)).toBe('');
    const badPdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Filter /FlateDecode >> stream\nBADBYTES\nendstream').buffer;
    expect(typeof (await extractPdfText(badPdf))).toBe('string');
  });
});

describe('Load Test — High-Volume Scale & Latency Budgets (HP Kentang Safe)', () => {
  it('summarizes 500 messy announcements in < 400ms with 100% schema consistency', () => {
    const t0 = performance.now();
    for (let i = 0; i < 500; i++) {
      const res = summarizeTaskMaterial(
        `Assalamualaikum\nMata Kuliah: Matkul${i % 8}\nTugas: Makalah Modul ${i}\n1. Cari referensi\n2. Tulis bab ${i % 5}\nDeadline 28 Desember 2026 jam 23:59 WIB`,
        { now: NOW }
      );
      expect(CreateTaskInputSchema.safeParse(res).success).toBe(true);
    }
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(400);
  });

  it('computes adaptive alarms, Mode Sela recommendations, and .ics/JSON round-trip across 1,000 tasks within tight budgets', () => {
    const tasks = Array.from({ length: 1000 }, (_, i) => {
      const day = 23 + (i % 25);
      const month = day > 31 ? 1 : 12;
      const year = day > 31 ? 2027 : 2026;
      const dom = day > 31 ? day - 31 : day;
      const dueDate = `${year}-${String(month).padStart(2, '0')}-${String(dom).padStart(2, '0')}`;
      const status = i % 10 === 0 ? 'inbox' : i % 7 === 0 ? 'done' : 'active';
      return TaskSchema.parse({
        id: `task-${i}`,
        title: `Tugas Beban ${i}`,
        course: `MK-${i % 6}`,
        description: `Ringkasan beban ${i}`,
        dueDate: status === 'inbox' ? null : dueDate,
        dueTime: status === 'inbox' ? null : '23:59',
        priority: i % 3 === 0 ? 'high' : i % 3 === 1 ? 'medium' : 'low',
        status,
        estimatedMinutes: 25,
        subtasks: [
          { id: `st-${i}-1`, taskId: `task-${i}`, title: 'Langkah 1', estimatedMinutes: 15, done: i % 2 === 0, position: 0 },
          { id: `st-${i}-2`, taskId: `task-${i}`, title: 'Langkah 2', estimatedMinutes: 25, done: false, position: 1 }
        ],
        attachments: [],
        snoozedUntil: null,
        version: 1,
        createdAt: '2026-12-23T01:00:00.000Z',
        updatedAt: '2026-12-23T01:00:00.000Z',
        deletedAt: i % 25 === 0 ? '2026-12-23T02:00:00.000Z' : null
      });
    });

    const tAlarm = performance.now();
    const alarms = computeScheduledAlarms(tasks, DEFAULT_USER_SETTINGS, NOW);
    const alarmMs = performance.now() - tAlarm;
    expect(alarmMs).toBeLessThan(250);
    expect(alarms.length).toBeGreaterThan(0);
    expect(new Set(alarms.map((a) => a.alarmId)).size).toBe(alarms.length);
    for (const alarm of alarms) {
      expect(alarm.triggerAtEpochMs).toBeGreaterThan(NOW.getTime());
    }

    const tSela = performance.now();
    const r15 = recommendSelaWork(tasks, 15, NOW);
    const r25 = recommendSelaWork(tasks, 25, NOW);
    const r45 = recommendSelaWork(tasks, 45, NOW);
    const selaMs = performance.now() - tSela;
    expect(selaMs).toBeLessThan(120);
    expect(r15).not.toBeNull();
    expect(r25).not.toBeNull();
    expect(r45).not.toBeNull();
    expect(r15!.estimatedMinutes).toBeLessThanOrEqual(15);
    expect(r25!.estimatedMinutes).toBeLessThanOrEqual(25);
    expect(r45!.estimatedMinutes).toBeLessThanOrEqual(45);

    const subset500 = tasks.slice(0, 500);
    const tExport = performance.now();
    const ics = exportTasksToIcs(subset500, { now: NOW });
    const json = exportBackupJson(subset500, DEFAULT_USER_SETTINGS, NOW);
    const restored = parseBackupJson(json);
    const exportMs = performance.now() - tExport;

    expect(exportMs).toBeLessThan(500);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(restored.tasks).toHaveLength(500);
    expect(restored.skippedCount).toBe(0);
  });
});
