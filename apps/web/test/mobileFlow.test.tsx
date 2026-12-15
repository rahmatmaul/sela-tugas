import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIMITS, MOCK_TASKS_V2 } from '@sela/contracts';
import { App } from '../src/App';
import { AppServicesProvider, createDefaultAppServices } from '../src/providers/AppServicesContext';
import { mockViewport } from './setup';

const FIXED_NOW = new Date(2026, 11, 8, 10, 0, 0); // 8 Des 2026 10:00 lokal

function renderMobile(seed = MOCK_TASKS_V2) {
  const services = createDefaultAppServices(seed, () => FIXED_NOW);
  return {
    services,
    ...render(
      <AppServicesProvider services={services}>
        <App />
      </AppServicesProvider>
    )
  };
}

function clickMobileFab() {
  const bottom = screen.getByLabelText('Navigasi bawah mobile');
  fireEvent.click(within(bottom).getByRole('button', { name: 'Tangkap cepat' }));
}

describe('Mobile Liquid Glass Flow (#13)', () => {
  beforeEach(() => {
    mockViewport(false);
  });

  it('saves a task to Inbox without due date, then schedules it from Inbox', async () => {
    const { services } = renderMobile();

    clickMobileFab();

    const dialog = await screen.findByRole('dialog', { name: 'Tangkap cepat' });
    const input = within(dialog).getByPlaceholderText(/Makalah IMK/i);
    fireEvent.change(input, { target: { value: 'Catat ide penelitian #Metlit !tinggi ~45m' } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan ke Inbox' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Tangkap cepat' })).toBeNull();
    });

    // Pindah ke tab Inbox lewat FloatingDock
    const dock = screen.getByRole('navigation', { name: 'Navigasi utama' });
    fireEvent.click(within(dock).getByRole('button', { name: /Inbox/i }));

    const card = await screen.findByRole('article', { name: 'Catat ide penelitian' });
    expect(card).toBeTruthy();
    const saved = (await services.sync.listTasks()).find((task) => task.title === 'Catat ide penelitian');
    expect(saved?.estimatedMinutes).toBe(45);

    // Atur tenggat langsung dari Inbox
    fireEvent.click(within(card).getByRole('button', { name: /Atur tenggat/i }));
    const scheduleForm = await screen.findByRole('form', { name: /Atur tenggat Catat ide penelitian/i });
    fireEvent.change(within(scheduleForm).getByLabelText('Tanggal tenggat'), {
      target: { value: '2026-12-10' }
    });
    fireEvent.click(within(scheduleForm).getByRole('button', { name: 'Jadwalkan' }));

    await waitFor(() => {
      expect(screen.queryByRole('article', { name: 'Catat ide penelitian' })).toBeNull();
    });
  });

  it('supports task CRUD and updates subtask progress percentage', async () => {
    renderMobile();

    const dock = screen.getByRole('navigation', { name: 'Navigasi utama' });
    fireEvent.click(within(dock).getByRole('button', { name: /Timeline/i }));

    const taskBtn = await screen.findByRole('button', {
      name: /Makalah Evaluasi Heuristik Liquid Glass/i
    });
    fireEvent.click(taskBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Detail tugas' });
    // Awal: 1 dari 3 selesai = 33%
    const progressbar = within(dialog).getByRole('progressbar', { name: 'Progres sub-tugas' });
    expect(progressbar.getAttribute('aria-valuenow')).toBe('33');

    // Centang sub-tugas kedua -> 2/3 = 67%
    const sub2 = within(dialog).getByRole('checkbox', {
      name: /Tulis analisis 5 prinsip evaluasi/i
    });
    fireEvent.click(sub2);
    await waitFor(() => {
      expect(progressbar.getAttribute('aria-valuenow')).toBe('67');
    });

    // Edit judul & simpan
    const titleField = within(dialog).getByLabelText(/Nama tugas/i);
    fireEvent.change(titleField, { target: { value: 'Makalah Evaluasi Heuristik v2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));

    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: 'Simpan perubahan' }).hasAttribute('disabled')).toBe(
        true
      );
    });

    // Hapus tugas
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus tugas' }));
    const confirmBox = await within(dialog).findByRole('alertdialog', { name: 'Konfirmasi' });
    fireEvent.click(within(confirmBox).getByRole('button', { name: 'Hapus tugas' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Detail tugas' })).toBeNull();
      expect(screen.queryByText('Makalah Evaluasi Heuristik v2')).toBeNull();
    });
  });

  it('enforces max 4 attachments and <= 6 MiB limit', async () => {
    renderMobile();

    clickMobileFab();
    const dialog = await screen.findByRole('dialog', { name: 'Tangkap cepat' });
    const fileInput = within(dialog).getByTestId('capture-file') as HTMLInputElement;

    // File > 6 MiB ditolak
    const oversized = new File([new Uint8Array(16)], 'besar.jpg', { type: 'image/jpeg' });
    Object.defineProperty(oversized, 'size', { value: LIMITS.MAX_ATTACHMENT_BYTES + 1 });
    fireEvent.change(fileInput, { target: { files: [oversized] } });
    expect(await within(dialog).findByRole('alert')).toHaveProperty(
      'textContent',
      'Ukuran file melebihi batas 6 MiB.'
    );

    // Tambah 4 file valid -> diterima, file ke-5 ditolak
    const validFiles = [1, 2, 3, 4, 5].map(
      (n) => new File([new Uint8Array(100)], `foto-${n}.jpg`, { type: 'image/jpeg' })
    );
    fireEvent.change(fileInput, { target: { files: validFiles } });

    await waitFor(() => {
      expect(within(dialog).getByText('Lampiran 4/4 · maks 6 MiB per file · VN maks 60 detik')).toBeTruthy();
    });
    expect(within(dialog).getByRole('alert').textContent).toContain('Maksimal 4 lampiran');
  });

  it('guards unsaved draft before closing Quick-Capture sheet', async () => {
    renderMobile();

    clickMobileFab();
    const dialog = await screen.findByRole('dialog', { name: 'Tangkap cepat' });

    fireEvent.change(within(dialog).getByPlaceholderText(/Makalah IMK/i), {
      target: { value: 'Draf belum disimpan' }
    });

    // Tekan tombol Tutup -> muncul konfirmasi, sheet belum tertutup
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    const alertDialog = await within(dialog).findByRole('alertdialog', {
      name: 'Konfirmasi buang draf'
    });
    expect(alertDialog.textContent).toContain('Draf belum tersimpan');

    // Pilih "Lanjut menulis" -> tetap terbuka
    fireEvent.click(within(alertDialog).getByRole('button', { name: 'Lanjut menulis' }));
    expect(screen.getByRole('dialog', { name: 'Tangkap cepat' })).toBeTruthy();

    // Tekan Escape -> konfirmasi lagi, lalu "Buang draf"
    fireEvent.keyDown(window, { key: 'Escape' });
    const alertDialog2 = await within(dialog).findByRole('alertdialog', {
      name: 'Konfirmasi buang draf'
    });
    fireEvent.click(within(alertDialog2).getByRole('button', { name: 'Buang draf' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Tangkap cepat' })).toBeNull();
    });
  });
});
