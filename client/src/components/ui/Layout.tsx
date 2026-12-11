import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Page title with an optional subtitle and actions on the right. */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** A round badge with initials, coloured by a stable hash of the name. */
export function Avatar({
  initials,
  name,
  size = 'md',
}: {
  initials: string;
  name: string;
  size?: 'sm' | 'md';
}) {
  const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  return (
    <span
      title={name}
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        size === 'sm' ? 'size-6 text-[10px]' : 'size-8 text-xs',
      )}
      style={{ background: `hsl(${hue} 45% 45%)` }}
    >
      {initials}
    </span>
  );
}

/** A row of tabs; each tab can show a count (DAY-02). */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          type="button"
          aria-selected={tab.value === value}
          onClick={() => onChange(tab.value)}
          className={cn(
            'flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold',
            tab.value === value ? 'bg-ink text-white' : 'text-ink-soft hover:bg-card',
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span
              className={cn('rounded-full px-1.5 text-xs', tab.value === value ? 'bg-white/20' : 'bg-line')}
            >
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Small label + big number, for summary strips (BOARD-05, DAY-05). */
export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: 'good' | 'warn' | 'bad';
}) {
  return (
    <div className="rounded-card border border-line bg-card px-4 py-3">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p
        className={cn(
          'mt-1 text-xl font-bold',
          tone === 'good' && 'text-good',
          tone === 'warn' && 'text-warn',
          tone === 'bad' && 'text-bad',
        )}
      >
        {value}
      </p>
    </div>
  );
}
