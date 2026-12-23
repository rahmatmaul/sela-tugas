import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOCK_TASKS_V2,
  createMockAlarmBridge,
  createMockAuthAdapter,
  createMockSyncAdapter
} from '@sela/contracts';
import { NotchRoot } from '../src/notch/NotchRoot';
import { DesktopServicesProvider } from '../src/providers/DesktopServicesContext';

const FIXED_NOW = new Date(2026, 11, 8, 14, 0, 0); // 8 Des 2026 14:00 lokal

afterEach(() => {
  cleanup();
});

describe('Sela Notch — Jemuran Tugas UI', () => {
  it('renders idle pill with nearest active task and expands chronologically on click', async () => {
    render(
      <DesktopServicesProvider seedTasks={MOCK_TASKS_V2}>
        <NotchRoot now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    const idleBtn = await screen.findByRole('button', {
      name: /Buka Sela Notch — Makalah Evaluasi Heuristik Liquid Glass/i
    });
    expect(idleBtn).toBeTruthy();

    fireEvent.click(idleBtn);

    const cards = await screen.findAllByRole('article');
    // 3 active tasks within 7 days (skips inbox and done)
    expect(cards).toHaveLength(3);
    expect(cards[0]?.textContent).toContain('Makalah Evaluasi Heuristik Liquid Glass');
    expect(cards[1]?.textContent).toContain('Laporan Praktikum Normalisasi 3NF & Indeks');
    expect(cards[2]?.textContent).toContain('Slide Presentasi Arsitektur DNS & TLS');
  });

  it('adds a new hanging task immediately via NotchQuickAdd', async () => {
    render(
      <DesktopServicesProvider seedTasks={MOCK_TASKS_V2}>
        <NotchRoot initialExpanded now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    await screen.findAllByRole('article');

    const input = screen.getByRole('textbox', { name: 'Catat tugas cepat' });
    fireEvent.change(input, { target: { value: 'Kumpul resume cloud computing' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Kumpul resume cloud computing')).toBeTruthy();
    });
    const cards = screen.getAllByRole('article');
    expect(cards).toHaveLength(4);
    expect(cards[0]?.textContent).toContain('Hari Ini');
  });

  it('activates Mini Mode Sela timer for next incomplete subtask and shows live clock in idle pill', async () => {
    render(
      <DesktopServicesProvider seedTasks={MOCK_TASKS_V2}>
        <NotchRoot initialExpanded now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    const selaButtons = await screen.findAllByRole('button', { name: /^Sela$/ });
    fireEvent.click(selaButtons[0]!);

    expect(screen.getByText('Tulis analisis 5 prinsip evaluasi')).toBeTruthy();
    expect(screen.getByTestId('mini-sela-clock').textContent).toBe('25:00');

    // Add 5 minutes -> 30:00
    fireEvent.click(screen.getByRole('button', { name: '+5m' }));
    expect(screen.getByTestId('mini-sela-clock').textContent).toBe('30:00');

    // Collapse to idle pill -> active focus timer remains visible
    fireEvent.click(screen.getByRole('button', { name: 'Tutup Sela Notch' }));
    const activeIdle = screen.getByRole('button', {
      name: /Mode Sela sedang berjalan/i
    });
    expect(activeIdle.textContent).toContain('30:00');
  });

  it('marks a hanging task done directly from the clothesline card', async () => {
    render(
      <DesktopServicesProvider seedTasks={MOCK_TASKS_V2}>
        <NotchRoot initialExpanded now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    const doneButton = await screen.findByRole('button', {
      name: 'Tandai Makalah Evaluasi Heuristik Liquid Glass selesai'
    });
    fireEvent.click(doneButton);

    await waitFor(() => {
      expect(screen.getAllByRole('article')).toHaveLength(2);
    });
  });

  it('renders calm empty state when there are no active tasks in the next 7 days', async () => {
    render(
      <DesktopServicesProvider seedTasks={[]}>
        <NotchRoot initialExpanded now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    expect(await screen.findByText('Sela lu lapang minggu ini.')).toBeTruthy();
  });

  it('auto-syncs incoming tasks from HP in realtime and re-syncs automatically on network reconnect', async () => {
    const sync = createMockSyncAdapter(MOCK_TASKS_V2);
    const listSpy = vi.spyOn(sync, 'listTasks');
    const services = {
      sync,
      auth: createMockAuthAdapter(),
      alarmBridge: createMockAlarmBridge(),
      webAppUrl: 'http://127.0.0.1:4317'
    };

    render(
      <DesktopServicesProvider services={services}>
        <NotchRoot initialExpanded now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    await screen.findAllByRole('article');
    const initialCalls = listSpy.mock.calls.length;

    // Simulate a task pushed remotely from HP without clicking any sync button
    await sync.createTask({
      title: 'Tugas dikirim otomatis dari HP',
      course: 'Mobile Dev',
      dueDate: '2026-12-08',
      dueTime: '21:00',
      status: 'active'
    });

    await waitFor(() => {
      expect(screen.getByText('Tugas dikirim otomatis dari HP')).toBeTruthy();
    });

    // Simulate laptop waking / Wi-Fi reconnecting -> triggers automatic background sync
    window.dispatchEvent(new Event('online'));
    await waitFor(() => {
      expect(listSpy.mock.calls.length).toBeGreaterThan(initialCalls);
    });
  });

  it('allows signing in from the Notch Account panel and switches header indicator to Sinkron', async () => {
    const sync = createMockSyncAdapter(MOCK_TASKS_V2);
    const services = {
      sync,
      auth: createMockAuthAdapter(),
      alarmBridge: createMockAlarmBridge(),
      webAppUrl: 'https://rahmatmaul.github.io/sela-tugas/',
      cloudConfigured: true
    };

    render(
      <DesktopServicesProvider services={services}>
        <NotchRoot initialExpanded now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    const openAuthBtn = await screen.findByRole('button', { name: 'Masuk' });
    fireEvent.click(openAuthBtn);

    const emailInput = screen.getByLabelText('Email akun');
    const passInput = screen.getByLabelText('Kata sandi');
    fireEvent.change(emailInput, { target: { value: 'maulana@kampus.ac.id' } });
    fireEvent.change(passInput, { target: { value: 'rahasia123' } });
    fireEvent.submit(emailInput.closest('form')!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sinkron' })).toBeTruthy();
    });
  });

  it('opens on QR 1x tab by default when supabaseConfig is present and renders QR + 6-char code', async () => {
    const core = await import('@sela/core');
    const cancel = vi.fn(async () => {});
    const hostSpy = vi.spyOn(core, 'startPairingHost').mockResolvedValue({
      code: 'R8T4WK',
      displayCode: 'R8T-4WK',
      qrPayload: 'https://rahmatmaul.github.io/sela-tugas/?pair=R8T4WK&pk=xyz',
      qrSvg: '<svg aria-label="qr-mock"></svg>',
      expiresAt: Date.now() + 180_000,
      cancel
    });

    const services = {
      sync: createMockSyncAdapter(MOCK_TASKS_V2),
      auth: createMockAuthAdapter(),
      alarmBridge: createMockAlarmBridge(),
      webAppUrl: 'https://rahmatmaul.github.io/sela-tugas/',
      cloudConfigured: true,
      supabaseConfig: {
        supabaseUrl: 'https://example.supabase.co',
        supabaseAnonKey: 'anon-key'
      }
    };

    render(
      <DesktopServicesProvider services={services}>
        <NotchRoot initialExpanded now={FIXED_NOW} />
      </DesktopServicesProvider>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Masuk' }));

    expect(await screen.findByTestId('notch-qr-panel')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByTestId('notch-qr-code').textContent).toBe('R8T-4WK');
    });
    expect(hostSpy).toHaveBeenCalledTimes(1);
    hostSpy.mockRestore();
  });
});
