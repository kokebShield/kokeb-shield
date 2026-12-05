import type { ReactNode } from 'react';
import { cn } from '../cn.js';

export function StepFlow({
  steps,
  currentIndex,
  label = 'Steps',
  children,
}: {
  steps: readonly string[];
  currentIndex: number;
  label?: string | undefined;
  children?: ReactNode;
}) {
  const list = (
    <ol className="flex flex-wrap gap-x-4 gap-y-1" aria-label={label}>
      {steps.map((step, index) => {
        const current = index === currentIndex;
        const done = index < currentIndex;
        return (
          <li
            key={step}
            aria-current={current ? 'step' : undefined}
            className="flex min-h-tap items-center gap-2"
          >
            <span
              aria-hidden="true"
              className={cn(
                'inline-flex size-7 shrink-0 items-center justify-center rounded-full border text-[0.85rem] font-medium',
                current && 'border-primary bg-primary text-on-primary',
                done && 'border-primary text-primary',
                !current && !done && 'border-border text-muted',
              )}
            >
              {index + 1}
            </span>
            <span className={cn('text-[1rem]', current ? 'font-medium text-ink' : 'text-muted')}>
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );

  if (!children) return list;

  return (
    <section className="rounded-card border border-border bg-surface">
      <div className="border-b border-border px-4 py-2">{list}</div>
      <div className="p-4">{children}</div>
    </section>
  );
}
