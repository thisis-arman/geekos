import { type LocalDay, type TimeEntryView, toLocalDay } from '@geekos/shared';
import { useLookups } from '@/lib/boot';
import { formatMinutes } from '@/lib/format';

/** Hour of the day (0–24, fractional) of an instant in a time zone. */
function hourIn(iso: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value('hour') + value('minute') / 60;
}

/**
 * TIME-07: a day's timer runs on an hour scale with a "now" line. The scale always stays inside
 * the day (defect A1 showed 00–82), and manual entries are listed under it.
 */
export function PunchCard({
  day,
  entries,
  timeZone,
}: {
  day: LocalDay;
  entries: TimeEntryView[];
  timeZone: string;
}) {
  const { departments } = useLookups();
  const timed = entries.filter((entry) => entry.startedAt && entry.endedAt);
  const isToday = day === toLocalDay(new Date(), timeZone);
  const nowHour = isToday ? hourIn(new Date().toISOString(), timeZone) : null;

  const blocks = timed.map((entry) => {
    const start = hourIn(entry.startedAt ?? '', timeZone);
    // A run that crossed midnight is drawn to the end of the day.
    const rawEnd = hourIn(entry.endedAt ?? '', timeZone);
    const end = rawEnd < start ? 24 : rawEnd;
    return { entry, start, end: Math.max(end, start + 0.1) };
  });
  const first = Math.min(
    8,
    ...blocks.map((block) => Math.floor(block.start)),
    ...(nowHour === null ? [] : [Math.floor(nowHour)]),
  );
  const last = Math.max(
    18,
    ...blocks.map((block) => Math.ceil(block.end)),
    ...(nowHour === null ? [] : [Math.ceil(nowHour)]),
  );
  const from = Math.max(0, first);
  const to = Math.min(24, last);
  const span = to - from;
  const position = (hour: number) => `${((Math.min(Math.max(hour, from), to) - from) / span) * 100}%`;
  const hours = Array.from({ length: span + 1 }, (_, index) => from + index);
  const total = entries.reduce((sum, entry) => sum + entry.minutes, 0);
  const manual = entries.filter((entry) => !entry.startedAt);

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="font-semibold">Punch card</h3>
        <span className="text-sm text-ink-muted">{formatMinutes(total)} logged</span>
      </div>
      <div
        className="relative h-14 rounded-xl bg-canvas"
        role="img"
        aria-label={`Timer runs between ${from}:00 and ${to}:00`}
      >
        {blocks.map(({ entry, start, end }) => (
          <div
            key={entry.id}
            className="absolute top-2 bottom-2 rounded-md opacity-85"
            style={{
              left: position(start),
              width: `calc(${position(end)} - ${position(start)})`,
              background: departments.get(entry.departmentId)?.color ?? 'var(--color-accent)',
            }}
            title={`${entry.task?.code ?? ''} · ${formatMinutes(entry.minutes)}`}
          />
        ))}
        {nowHour !== null && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-bad"
            style={{ left: position(nowHour) }}
            aria-hidden
          />
        )}
      </div>
      <div className="relative mt-1 h-4 text-[10px] text-ink-muted">
        {hours
          .filter((hour) => span <= 12 || hour % 2 === 0)
          .map((hour) => (
            <span key={hour} className="absolute -translate-x-1/2" style={{ left: position(hour) }}>
              {String(hour).padStart(2, '0')}
            </span>
          ))}
      </div>
      {manual.length > 0 && (
        <p className="mt-3 text-sm text-ink-muted">
          Logged without a timer:{' '}
          {manual.map((entry) => `${entry.task?.code ?? 'task'} ${formatMinutes(entry.minutes)}`).join(', ')}
        </p>
      )}
    </div>
  );
}
