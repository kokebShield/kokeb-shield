import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn.js';

type Variant = 'default' | 'accent' | 'danger';

const topColor: Record<Variant, string> = {
  default: 'var(--border)',
  accent: 'var(--accent)',
  danger: 'var(--danger)',
};

export function Card({
  variant,
  tone = 'accent',
  eyebrow,
  title,
  children,
  className,
  style,
  ...props
}: HTMLAttributes<HTMLElement> & {
  variant?: Variant | undefined;
  tone?: 'accent' | 'danger' | 'none' | undefined;
  eyebrow?: ReactNode;
  title?: ReactNode;
  children: ReactNode;
}) {
  const resolved: Variant =
    variant ?? (tone === 'danger' ? 'danger' : tone === 'none' ? 'default' : 'accent');

  return (
    <section
      className={cn('rounded-card border border-border bg-surface p-4', className)}
      style={{
        borderTopWidth: 3,
        borderTopStyle: 'solid',
        borderTopColor: topColor[resolved],
        ...style,
      }}
      {...props}
    >
      {eyebrow ? (
        <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
          {eyebrow}
        </p>
      ) : null}
      {title ? <h2 className="font-display text-[1.15rem] text-ink">{title}</h2> : null}
      {children}
    </section>
  );
}
