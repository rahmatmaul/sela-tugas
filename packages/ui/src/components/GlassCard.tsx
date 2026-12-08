import type { HTMLAttributes, ReactNode } from 'react';

export type GlassCardVariant = 'elevated' | 'subtle' | 'interactive';

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: GlassCardVariant;
  children: ReactNode;
}

export function GlassCard({
  variant = 'elevated',
  className = '',
  children,
  ...rest
}: GlassCardProps) {
  const variantClass =
    variant === 'elevated'
      ? 'sela-glass sela-glass--elevated'
      : variant === 'subtle'
        ? 'sela-glass sela-glass--subtle'
        : 'sela-glass sela-glass--interactive';

  return (
    <div className={`${variantClass} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
