import { cn } from '../cn.js';

export function Badge({
  children,
  tone = 'muted',
}: {
  children: string;
  tone?: 'muted' | 'warning' | 'info' | 'danger' | 'sage' | undefined;
}) {
  const map = {
    muted: 'bg-surface-2 text-muted border-border',
    warning: 'bg-transparent text-warning border-warning',
    info: 'bg-transparent text-info border-info',
    danger: 'bg-transparent text-danger border-danger',
    sage: 'bg-sage text-on-sage border-transparent',
  } as const;

  return (
    <span
      className={cn(
        'inline-flex min-h-8 items-center rounded-card border px-2 py-1 text-[12px] font-medium tracking-wide',
        map[tone],
      )}
    >
      {children}
    </span>
  );
}
