export interface ProgressBarProps {
  value: number;
  label?: string;
  showValue?: boolean;
}

export function ProgressBar({ value, label = 'Progres tugas', showValue = true }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', width: '100%' }}>
      {showValue && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.75rem',
            color: 'var(--ink-secondary)'
          }}
        >
          <span>{label}</span>
          <span className="sela-tabular" style={{ fontWeight: 600 }}>
            {clamped}%
          </span>
        </div>
      )}
      <div
        className="sela-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div className="sela-progress-fill" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}
