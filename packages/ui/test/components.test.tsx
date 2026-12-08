import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FloatingDock,
  GlassCard,
  GlassSheet,
  ProgressBar,
  TouchButton,
  UrgencyBadge
} from '../src/index';

afterEach(() => {
  cleanup();
});

describe('@sela/ui Liquid Glass primitives', () => {
  it('renders GlassCard with the matching optical variant class', () => {
    const { container } = render(<GlassCard variant="interactive">Isi kartu</GlassCard>);
    expect(container.firstElementChild?.className).toContain('sela-glass--interactive');
    expect(screen.getByText('Isi kartu')).toBeTruthy();
  });

  it('opens GlassSheet with dialog semantics and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <GlassSheet open title="Catat cepat" onClose={onClose}>
        <p>Form cepat</p>
      </GlassSheet>
    );

    const dialog = screen.getByRole('dialog', { name: 'Catat cepat' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders FloatingDock with aria-current and handles tab selection', () => {
    const onSelect = vi.fn();
    render(
      <FloatingDock
        activeId="inbox"
        onSelect={onSelect}
        items={[
          { id: 'focus', label: 'Fokus', icon: <span>F</span> },
          { id: 'inbox', label: 'Inbox', icon: <span>I</span>, badgeCount: 2 }
        ]}
      />
    );

    const inboxButton = screen.getByRole('button', { name: 'Inbox (2)' });
    expect(inboxButton.getAttribute('aria-current')).toBe('page');

    fireEvent.click(screen.getByRole('button', { name: 'Fokus' }));
    expect(onSelect).toHaveBeenCalledWith('focus');
  });

  it('renders UrgencyBadge with both visible text and SVG icon (not color alone)', () => {
    const { container } = render(<UrgencyBadge label="H-1 Urgent" priority="high" />);
    expect(screen.getByText('H-1 Urgent')).toBeTruthy();
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.firstElementChild?.getAttribute('data-urgency')).toBe('urgent');
  });

  it('clamps ProgressBar values between 0 and 100 with proper ARIA attributes', () => {
    render(<ProgressBar value={140} label="Sub-tugas" />);
    const bar = screen.getByRole('progressbar', { name: 'Sub-tugas' });
    expect(bar.getAttribute('aria-valuenow')).toBe('100');
    expect(screen.getByText('100%')).toBeTruthy();
  });

  it('renders TouchButton with accessible touch class and click behavior', () => {
    const onClick = vi.fn();
    render(
      <TouchButton variant="glass" onClick={onClick}>
        Mulai Sela
      </TouchButton>
    );
    const button = screen.getByRole('button', { name: 'Mulai Sela' });
    expect(button.className).toContain('sela-touch-btn--glass');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
