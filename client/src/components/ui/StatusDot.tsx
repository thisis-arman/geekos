import { cn } from '@/lib/cn';

const TONES = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', muted: 'bg-ink-muted' } as const;

/** A small coloured dot with a text label; colour is never the only signal (NFR-20). */
export function StatusDot({ tone, label }: { tone: keyof typeof TONES; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink-soft">
      <span aria-hidden className={cn('size-2 rounded-full', TONES[tone])} />
      {label}
    </span>
  );
}
