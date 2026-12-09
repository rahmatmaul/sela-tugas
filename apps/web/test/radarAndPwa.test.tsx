import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Task } from '@sela/contracts';
import manifestRaw from '../public/manifest.webmanifest?raw';
import { App } from '../src/App';
import { AppServicesProvider, createDefaultAppServices } from '../src/providers/AppServicesContext';
import { buildServiceWorkerSource } from '../src/pwa/serviceWorkerTemplate';
import { mockViewport } from './setup';

const FIXED_NOW = new Date(2026, 11, 8, 10, 0, 0); // Selasa 8 Des 2026

function makeTask(id: string, title: string, dueDate: string): Task {
  return {
    id,
    title,
    course: 'Rekayasa Perangkat Lunak',
    description: '',
    dueDate,
    dueTime: '23:59',
    priority: 'high',
    status: 'active',
    estimatedMinutes: 30,
    subtasks: [],
    attachments: [],
    snoozedUntil: null,
    version: 1,
    createdAt: '2026-12-08T08:00:00.000Z',
    updatedAt: '2026-12-08T08:00:00.000Z',
    deletedAt: null
  };
}

describe('Radar Penumpukan 14 Hari & PWA (#15)', () => {
  beforeEach(() => {
    mockViewport(false);
  });

  it('shows Crash Warning for a day with >= 3 active tasks and filters on day click', async () => {
    const busyTasks: Task[] = [
      makeTask('t1', 'Tugas A', '2026-12-17'),
      makeTask('t2', 'Tugas B', '2026-12-17'),
      makeTask('t3', 'Tugas C', '2026-12-17'),
      makeTask('t4', 'Tugas D', '2026-12-10')
    ];
    const services = createDefaultAppServices(busyTasks, () => FIXED_NOW);

    render(
      <AppServicesProvider services={services}>
        <App initialTab="timeline" />
      </AppServicesProvider>
    );

    const warning = await screen.findByTestId('crash-warning');
    expect(warning.textContent).toContain('Kamis 17 Des padat (3 tugas)');

    // Sebelum filter: Tugas D (10 Des) tampil
    expect(screen.getByText('Tugas D')).toBeTruthy();

    // Klik hari 17 Des pada radar -> hanya tampil tugas hari itu
    const dayBtn = screen.getByRole('button', { name: /Kamis 17 Des: 3 tugas, padat/i });
    fireEvent.click(dayBtn);

    await waitFor(() => {
      expect(screen.queryByText('Tugas D')).toBeNull();
    });
    const list = screen.getByTestId('timeline-list');
    expect(within(list).getByText('Tugas A')).toBeTruthy();
    expect(within(list).getByText('Tugas B')).toBeTruthy();
    expect(within(list).getByText('Tugas C')).toBeTruthy();

    // Hapus filter -> Tugas D kembali tampil
    fireEvent.click(screen.getByRole('button', { name: 'Hapus filter' }));
    expect(await screen.findByText('Tugas D')).toBeTruthy();
  });

  it('renders clean empty state when 14 days have no active tasks', async () => {
    const services = createDefaultAppServices([], () => FIXED_NOW);
    render(
      <AppServicesProvider services={services}>
        <App initialTab="timeline" />
      </AppServicesProvider>
    );

    const empty = await screen.findByTestId('radar-empty');
    expect(empty.textContent).toContain('14 hari ke depan masih lega');
    expect(screen.queryByTestId('crash-warning')).toBeNull();
  });

  it('provides a valid PWA manifest and offline service worker template', () => {
    const manifest = JSON.parse(manifestRaw) as {
      name: string;
      display: string;
      icons: Array<{ sizes: string; purpose?: string }>;
    };

    expect(manifest.name).toBe('Sela Tugas');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i) => i.sizes === '192x192')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);

    const sw = buildServiceWorkerSource(['./', './index.html', './assets/app.js'], 'sela-v2-test');
    expect(sw).toContain('sela-v2-test');
    expect(sw).toContain('caches.open(CACHE_NAME)');
    expect(sw).toContain('./index.html');
  });
});
