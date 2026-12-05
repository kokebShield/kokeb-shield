import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn.js';

type Variant = 'primary' | 'ghost' | 'quiet' | 'danger';

export function Button({
  variant = 'primary',
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant | undefined;
  children: ReactNode;
}) {
  const styles: Record<Variant, string> = {
    primary: 'bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50',
    ghost: 'bg-transparent text-ink border border-border hover:bg-surface-2 disabled:opacity-50',
    quiet: 'bg-surface-2 text-ink hover:border-border border border-transparent',
    danger: 'bg-transparent text-danger border border-danger hover:bg-surface-2',
  };

  return (
    <button
      type="button"
      className={cn(
        'inline-flex min-h-tap min-w-tap items-center justify-center gap-2 rounded-card px-4 text-[1rem] font-medium',
        styles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
