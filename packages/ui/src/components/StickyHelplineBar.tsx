import { cn } from '../cn.js';

export function StickyHelplineBar({
  note = "Note: Calls appear in your phone's call history.",
  className,
  sticky = true,
}: {
  note?: string | undefined;
  className?: string | undefined;
  sticky?: boolean | undefined;
}) {
  return (
    <div
      role="region"
      aria-label="Helplines"
      className={cn(
        'border-b border-border bg-surface px-3 py-2',
        sticky && 'sticky top-0 z-30',
        className,
      )}
    >
      <p className="font-display text-[1rem] font-medium">
        <a
          className="inline-flex min-h-tap items-center text-ink underline-offset-2 hover:underline"
          href="tel:991"
        >
          991 Police
        </a>
        <span className="text-muted" aria-hidden="true">
          {' '}
          ·{' '}
        </span>
        <a
          className="inline-flex min-h-tap items-center text-ink underline-offset-2 hover:underline"
          href="tel:7711"
        >
          7711 Helpline
        </a>
      </p>
      <p className="text-[1rem] text-muted">{note}</p>
    </div>
  );
}
