import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOCK_TASKS_V2,
  createMockAlarmBridge,
  createMockAuthAdapter,
  createMockSyncAdapter
} from '@sela/contracts';
import * as core from '@sela/core';
import { AppServicesProvider, createPreviewStore, type AppServices } from '../src/providers/AppServicesContext';
import { AuthPanel } from '../src/views/AuthPanel';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function createCloudMockServices(): AppServices {
  return {
    sync: createMockSyncAdapter(MOCK_TASKS_V2),
    auth: createMockAuthAdapter(),
    alarmBridge: createMockAlarmBridge(),
    previews: createPreviewStore(),
    now: () => new Date(2026, 11, 23, 8, 0, 0),
    cloudConfigured: true,
    supabaseConfig: {
      supabaseUrl: 'https://example.supabase.co',
      supabaseAnonKey: 'anon-test-key'
    }
  };
}

describe('AuthPanel — QR 1x Sekali Seumur Hidup UI', () => {
  it('opens on QR 1x tab by default when cloud is configured and pairs via 6-char code', async () => {
    const approveSpy = vi
      .spyOn(core, 'approvePairingFromDevice')
      .mockResolvedValue({
        paired: true,
        email: 'pair.12345678@sync.selatugas.app',
        createdNewIdentity: true
      });

    render(
      <AppServicesProvider services={createCloudMockServices()}>
        <AuthPanel />
      </AppServicesProvider>
    );

    expect(screen.getByTestId('qr-pairing-section')).toBeTruthy();
    const input = screen.getByPlaceholderText('K7M-94P');
    fireEvent.change(input, { target: { value: 'k7m94p' } });
    expect((input as HTMLInputElement).value).toBe('K7M-94P');

    fireEvent.click(screen.getByRole('button', { name: 'Hubungkan' }));

    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith(
        { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon-test-key' },
        'K7M-94P',
        expect.any(Object)
      );
    });
    expect(await screen.findByText(/terhubung permanen seumur hidup/i)).toBeTruthy();
  });

  it('shows 1-tap approval banner when opened via ?pair= QR URL deep link', async () => {
    const onHandled = vi.fn();
    const approveSpy = vi
      .spyOn(core, 'approvePairingFromDevice')
      .mockResolvedValue({
        paired: true,
        email: 'pair.abcdef01@sync.selatugas.app',
        createdNewIdentity: false
      });

    const deepLink = 'https://rahmatmaul.github.io/sela-tugas/?pair=H8P2KQ&pk=testkey123';
    render(
      <AppServicesProvider services={createCloudMockServices()}>
        <AuthPanel initialPairPayload={deepLink} onPairHandled={onHandled} />
      </AppServicesProvider>
    );

    expect(screen.getByText(/QR Laptop terdeteksi/i)).toBeTruthy();
    expect(screen.getByText('H8P-2KQ')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hubungkan Laptop Sekarang' }));

    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith(
        expect.any(Object),
        deepLink,
        expect.any(Object)
      );
      expect(onHandled).toHaveBeenCalledTimes(1);
    });
  });

  it('renders QR Code SVG when user clicks Tampilkan QR di Layar Ini', async () => {
    const cancel = vi.fn(async () => {});
    vi.spyOn(core, 'startPairingHost').mockResolvedValue({
      code: 'M4N7PR',
      displayCode: 'M4N-7PR',
      qrPayload: 'https://rahmatmaul.github.io/sela-tugas/?pair=M4N7PR&pk=abc',
      qrSvg: '<svg data-testid="mock-qr-svg"></svg>',
      expiresAt: Date.now() + 180_000,
      cancel
    });

    render(
      <AppServicesProvider services={createCloudMockServices()}>
        <AuthPanel />
      </AppServicesProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan QR di Layar Ini' }));

    expect(await screen.findByTestId('web-host-qr')).toBeTruthy();
    expect(screen.getByText('M4N-7PR')).toBeTruthy();
  });
});
