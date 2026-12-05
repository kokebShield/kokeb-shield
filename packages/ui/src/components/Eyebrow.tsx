import type { ReactNode } from 'react';

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
      {children}
    </p>
  );
}
