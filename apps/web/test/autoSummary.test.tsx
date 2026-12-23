import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMockAlarmBridge, createMockAuthAdapter, createMockSyncAdapter } from '@sela/contracts';
import { QuickCaptureSheet } from '../src/components/QuickCaptureSheet';
import { extractPdfText, readDocumentText } from '../src/lib/documentReader';
import { AppServicesProvider, createPreviewStore, type AppServices } from '../src/providers/AppServicesContext';

const NOW = new Date(2026, 11, 23, 8, 0, 0);

afterEach(() => {
  cleanup();
});

function makeServices(): AppServices {
  return {
    sync: createMockSyncAdapter([]),
    auth: createMockAuthAdapter(),
    alarmBridge: createMockAlarmBridge(),
    previews: createPreviewStore(),
    now: () => NOW,
    cloudConfigured: false
  };
}

describe('Offline Auto-Summary & Local Document Reader', () => {
  it('extracts text from uncompressed PDF streams and plain TXT files offline', async () => {
    const fakePdf =
      '%PDF-1.4\n1 0 obj << /Length 68 >> stream\nBT\n(Tugas: Makalah Sistem Operasi) Tj\n(Deadline 27 Desember 2026) Tj\nET\nendstream\nendobj\n%%EOF';
    const buf = new TextEncoder().encode(fakePdf).buffer;
    const pdfText = await extractPdfText(buf);
    expect(pdfText).toContain('Makalah Sistem Operasi');
    expect(pdfText).toContain('27 Desember 2026');

    const txtBlob = new Blob(['Tugas: Review Jurnal AI\n1. Baca abstrak\n2. Tulis kesimpulan'], {
      type: 'text/plain'
    }) as Blob & { name: string };
    txtBlob.name = 'instruksi.txt';
    const doc = await readDocumentText(txtBlob);
    expect(doc.supported).toBe(true);
    expect(doc.text).toContain('Review Jurnal AI');
  });

  it('summarizes messy WhatsApp announcement inside QuickCaptureSheet and saves subtasks + clean summary', async () => {
    const services = makeServices();
    render(
      <AppServicesProvider services={services}>
        <QuickCaptureSheet open onClose={() => {}} />
      </AppServicesProvider>
    );

    const textarea = screen.getByLabelText(/Bahan mentah \/ tempel chat WA/i);
    fireEvent.change(textarea, {
      target: {
        value: [
          '[08:05, 23/12/2026] Bu Sari: Assalamualaikum teman-teman',
          'Mata Kuliah: Pemrograman Web',
          'Tugas: Laporan Uji Usability Landing Page',
          '1. Siapkan 5 responden mahasiswa',
          '2. Catat kendala dan tangkapan layar',
          '3. Kumpulkan format PDF sebelum 26 Desember 2026 jam 21:00 WIB'
        ].join('\n')
      }
    });

    fireEvent.click(screen.getByRole('button', { name: /Rapikan & Ringkas Otomatis/i }));

    expect(await screen.findByTestId('auto-summary-preview')).toBeTruthy();
    expect(screen.getByText('Siapkan 5 responden mahasiswa')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Simpan Tugas' }));

    await waitFor(async () => {
      const tasks = await services.sync.listTasks();
      expect(tasks).toHaveLength(1);
      expect(tasks[0]?.title).toBe('Laporan Uji Usability Landing Page');
      expect(tasks[0]?.course).toBe('Pemrograman Web');
      expect(tasks[0]?.dueDate).toBe('2026-12-26');
      expect(tasks[0]?.dueTime).toBe('21:00');
      expect(tasks[0]?.subtasks.length).toBe(3);
      expect(tasks[0]?.description).toContain('Ringkasan Inti:');
    });
  });
});
