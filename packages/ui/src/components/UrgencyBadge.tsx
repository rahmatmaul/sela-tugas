import type { TaskPriority } from '@sela/contracts';

export type UrgencyTone = 'urgent' | 'warning' | 'calm';

export interface UrgencyBadgeProps {
  label: string;
  tone?: UrgencyTone;
  priority?: TaskPriority;
}

function resolveTone(tone?: UrgencyTone, priority?: TaskPriority): UrgencyTone {
  if (tone) return tone;
  if (priority === 'high') return 'urgent';
  if (priority === 'medium') return 'warning';
  return 'calm';
}

function BadgeIcon({ tone }: { tone: UrgencyTone }) {
  if (tone === 'urgent') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M8 2.25 14 13H2L8 2.25Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M8 6.5v3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <circle cx="8" cy="11.25" r="0.85" fill="currentColor" />
      </svg>
    );
  }
  if (tone === 'warning') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.75" />
        <path d="M8 4.75V8.25L10.5 9.75" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.75" />
      <path d="M5.5 8.25 7.25 10 10.75 6.25" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function UrgencyBadge({ label, tone, priority }: UrgencyBadgeProps) {
  const resolved = resolveTone(tone, priority);
  return (
    <span className={`sela-badge sela-badge--${resolved}`} data-urgency={resolved}>
      <BadgeIcon tone={resolved} />
      <span>{label}</span>
    </span>
  );
}
