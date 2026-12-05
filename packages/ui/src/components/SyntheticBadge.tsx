import { cn } from '../cn.js';

export function SyntheticBadge({ className }: { className?: string | undefined }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-warning px-3 py-1 text-[12px] font-medium uppercase tracking-[0.14em] text-warning',
        className,
      )}
    >
      SYNTHETIC DEMO
    </span>
  );
}
