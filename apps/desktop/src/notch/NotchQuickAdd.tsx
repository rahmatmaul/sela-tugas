import { useState, type FormEvent, type RefObject } from 'react';

export interface NotchQuickAddProps {
  inputRef?: RefObject<HTMLInputElement | null>;
  onAdd: (rawTitle: string) => Promise<void>;
  onFocusChange: (focused: boolean) => void;
}

export function NotchQuickAdd({ inputRef, onAdd, onFocusChange }: NotchQuickAddProps) {
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAdd(trimmed);
      setValue('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="notch-quick-add" onSubmit={handleSubmit}>
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 3.25v9.5M3.25 8h9.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
      <input
        ref={inputRef}
        type="text"
        value={value}
        maxLength={140}
        placeholder="Catat cepat lalu Enter..."
        aria-label="Catat tugas cepat"
        onChange={(e) => setValue(e.target.value)}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
      />
      {value.trim().length > 0 && (
        <button type="submit" className="notch-submit-btn" disabled={submitting}>
          Simpan
        </button>
      )}
    </form>
  );
}
