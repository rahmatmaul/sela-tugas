import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type TouchButtonVariant = 'primary' | 'glass' | 'ghost' | 'danger';

export interface TouchButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: TouchButtonVariant;
  children: ReactNode;
}

export function TouchButton({
  variant = 'primary',
  type = 'button',
  className = '',
  children,
  ...rest
}: TouchButtonProps) {
  return (
    <button
      type={type}
      className={`sela-touch-btn sela-touch-btn--${variant} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
