import type { ReactNode } from 'react';
import { cn } from '../cn.js';

export function SagePanel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <aside
      className={cn(
        'rounded-card bg-sage px-4 py-3 text-[1rem] leading-relaxed text-on-sage',
        className,
      )}
    >
      {children}
    </aside>
  );
}
