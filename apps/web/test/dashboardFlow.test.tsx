import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOCK_TASKS_V2 } from '@sela/contracts';
import { App } from '../src/App';
import { AppServicesProvider, createDefaultAppServices } from '../src/providers/AppServicesContext';
import { mockViewport } from './setup';

const FIXED_NOW = new Date(2026, 11, 8, 10, 0, 0);

function renderDesktop(seed = MOCK_TASKS_V2) {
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

describe('Web Dashboard Flow (#14)', () => {
  beforeEach(() => {
    mockViewport(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens Command Palette with Ctrl+K, adds 1-line task, and navigates tabs', async () => {
    const { services } = renderDesktop();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const palette = await screen.findByTestId('command-palette');
    const combo = within(palette).getByRole('combobox');

    fireEvent.change(combo, { target: { value: 'Resume AI besok 21:00 #Kecerdasan !tinggi ~45m' } });
    fireEvent.keyDown(combo, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.queryByTestId('command-palette')).toBeNull();
    });

    // Buka lagi Ctrl+K dan lompat ke Timeline
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const palette2 = await screen.findByTestId('command-palette');
    const combo2 = within(palette2).getByRole('combobox');
    fireEvent.change(combo2, { target: { value: 'Timeline' } });
    fireEvent.click(within(palette2).getByRole('button', { name: /Buka Timeline/i }));

    expect(await screen.findByText('Resume AI')).toBeTruthy();
    const saved = (await services.sync.listTasks()).find((task) => task.title === 'Resume AI');
    expect(saved?.estimatedMinutes).toBe(45);
  });

  it('runs Mode Sela Focus timer and toggles subtask checklist', async () => {
    renderDesktop();

    // Tunggu tugas termuat dan timer muncul sebelum fake timers aktif
    await screen.findByTestId('timer');
    vi.useFakeTimers();

    // Pilih slot 15m -> rekomendasi sub-tugas yang muat 15m
    fireEvent.click(screen.getByRole('button', { name: /Ada sela 15m/i }));
    expect(screen.getByTestId('timer').textContent).toBe('15:00');

    // Mulai timer & majukan 2 detik
    fireEvent.click(screen.getByRole('button', { name: /Start/i }));
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('timer').textContent).toBe('14:58');

    // Pause timer
    fireEvent.click(screen.getByRole('button', { name: /Pause/i }));
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId('timer').textContent).toBe('14:58');

    // Centang salah satu sub-tugas di checklist
    vi.useRealTimers();
    const firstUnchecked = screen
      .getAllByRole('checkbox')
      .find((cb) => !(cb as HTMLInputElement).checked);
    expect(firstUnchecked).toBeTruthy();
    fireEvent.click(firstUnchecked!);

    await waitFor(() => {
      expect((firstUnchecked as HTMLInputElement).checked).toBe(true);
    });
  });

  it('updates custom reminder time, previews tones, and signs in with Email OTP', async () => {
    const { services } = renderDesktop();
    const previewSpy = vi.spyOn(services.alarmBridge, 'previewTone');

    const nav = screen.getByRole('navigation', { name: 'Navigasi desktop' });
    fireEvent.click(within(nav).getByRole('button', { name: /Setelan/i }));

    const timeInput = await screen.findByLabelText('Jam pengingat harian');
    fireEvent.change(timeInput, { target: { value: '07:30' } });

    await waitFor(async () => {
      const saved = await services.sync.getSettings();
      expect(saved.reminderHour).toBe(7);
      expect(saved.reminderMinute).toBe(30);
    });

    // Preview nada
    fireEvent.click(screen.getByRole('button', { name: 'Nada Mendesak' }));
    await waitFor(() => {
      expect(previewSpy).toHaveBeenCalledWith('urgent');
    });

    // Guest -> Email OTP (6 digit)
    expect(screen.getByTestId('auth-status').textContent).toContain('Mode Tamu (Lokal)');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'robby@kampus.ac.id' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim kode OTP' }));

    const otpInput = await screen.findByLabelText(/Kode OTP/i);
    fireEvent.change(otpInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verifikasi' }));

    await waitFor(() => {
      expect(screen.getByTestId('auth-status').textContent).toContain('robby@kampus.ac.id');
    });
  });
});
