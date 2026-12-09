import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOCK_TASKS_V2,
  createMockAuthAdapter,
  createMockSyncAdapter
} from '@sela/contracts';
import { App } from '../src/App';
import { createAndroidAlarmBridge } from '../src/bridges/androidAlarmBridge';
import {
  AppServicesProvider,
  createPreviewStore,
  type AppServices
} from '../src/providers/AppServicesContext';

const FIXED_NOW = new Date(2026, 11, 8, 10, 0, 0);

afterEach(() => {
  delete window.SelaAndroidV2;
  vi.restoreAllMocks();
});

describe('M2 Cross-Track E2E Integration (#19)', () => {
  it('syncs adaptive alarms, widget summary, headless pending actions, and WhatsApp share via SelaAndroidV2', async () => {
    const syncAlarmsMock = vi.fn();
    const updateWidgetMock = vi.fn();
    const previewToneMock = vi.fn();
    let sharedConsumed = false;
    let pendingDrained = false;

    window.SelaAndroidV2 = {
      syncAlarms: syncAlarmsMock,
      previewTone: previewToneMock,
      drainPendingActions: () => {
        if (pendingDrained) return '[]';
        pendingDrained = true;
        return JSON.stringify([
          {
            taskId: 'task-jarkom-slide',
            action: 'mark_done',
            triggeredAt: '2026-12-08T09:30:00.000Z'
          }
        ]);
      },
      consumeSharedPayload: () => {
        if (sharedConsumed) return null;
        sharedConsumed = true;
        return JSON.stringify({
          text: 'Presentasi AI besok 13:00 #AI !tinggi'
        });
      },
      updateWidgetSummary: updateWidgetMock
    };

    const sync = createMockSyncAdapter(MOCK_TASKS_V2);
    const services: AppServices = {
      sync,
      auth: createMockAuthAdapter(),
      alarmBridge: createAndroidAlarmBridge(),
      previews: createPreviewStore(),
      now: () => FIXED_NOW,
      cloudConfigured: false
    };

    render(
      <AppServicesProvider services={services}>
        <App initialTab="timeline" />
      </AppServicesProvider>
    );

    // 1. WhatsApp share parsed via @sela/core and saved automatically
    await waitFor(() => {
      expect(screen.getAllByText(/Presentasi AI/i).length).toBeGreaterThanOrEqual(1);
    });

    // 2. Native Android bridge received computed ScheduledAlarm[] & widget summary
    await waitFor(() => {
      expect(syncAlarmsMock).toHaveBeenCalled();
      expect(updateWidgetMock).toHaveBeenCalled();
    });
    const lastAlarmsJson = syncAlarmsMock.mock.calls.at(-1)?.[0] as string;
    const alarms = JSON.parse(lastAlarmsJson) as Array<{ alarmId: string; tone: string }>;
    expect(alarms.length).toBeGreaterThan(0);

    // 3. Headless pending action marked task-jarkom-slide as done
    const allTasks = await sync.listTasks();
    const jarkom = allTasks.find((t) => t.id === 'task-jarkom-slide');
    expect(jarkom?.status).toBe('done');
  });

  it('exports calendar .ics and portable backup .json from SettingsView via @sela/export', async () => {
    const sync = createMockSyncAdapter(MOCK_TASKS_V2);
    const services: AppServices = {
      sync,
      auth: createMockAuthAdapter(),
      alarmBridge: createAndroidAlarmBridge(),
      previews: createPreviewStore(),
      now: () => FIXED_NOW,
      cloudConfigured: false
    };

    render(
      <AppServicesProvider services={services}>
        <App initialTab="settings" />
      </AppServicesProvider>
    );

    const icsBtn = await screen.findByRole('button', { name: 'Ekspor Kalender (.ics)' });
    fireEvent.click(icsBtn);
    expect(await screen.findByText(/sela-tugas\.ics/i)).toBeTruthy();

    const jsonBtn = screen.getByRole('button', { name: 'Unduh Backup (.json)' });
    fireEvent.click(jsonBtn);
    expect(await screen.findByText(/sela-tugas-backup\.json/i)).toBeTruthy();
  });
});
