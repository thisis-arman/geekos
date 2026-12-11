import { type CommandCenterView } from '@geekos/shared';
import { useLookups } from '@/lib/boot';
import { formatMinutes } from '@/lib/format';

/** CMD-01: hours per day stacked by department, with the team plan as a line across each bar. */
export function HoursChart({ days }: { days: CommandCenterView['hoursByDay'] }) {
  const { departments } = useLookups();
  const max = Math.max(
    1,
    ...days.map((day) =>
      Math.max(
        day.planMinutes,
        Object.values(day.byDepartment).reduce((sum, value) => sum + value, 0),
      ),
    ),
  );
  const used = [...new Set(days.flatMap((day) => Object.keys(day.byDepartment)))];
  return (
    <div>
      <div
        className="flex h-44 items-end gap-2"
        role="img"
        aria-label="Hours logged per day against the plan"
      >
        {days.map((day) => {
          const total = Object.values(day.byDepartment).reduce((sum, value) => sum + value, 0);
          return (
            <div
              key={day.day}
              className="relative flex h-full flex-1 flex-col justify-end"
              title={`${day.day}: ${formatMinutes(total)} of ${formatMinutes(day.planMinutes)} planned`}
            >
              {day.planMinutes > 0 && (
                <div
                  className="absolute inset-x-0 border-t-2 border-dashed border-ink-muted/60"
                  style={{ bottom: `${(day.planMinutes / max) * 100}%` }}
                />
              )}
              {used.map((id) => {
                const minutes = day.byDepartment[id] ?? 0;
                return minutes > 0 ? (
                  <div
                    key={id}
                    style={{
                      height: `${(minutes / max) * 100}%`,
                      background: departments.get(id)?.color ?? '#888',
                    }}
                    className="w-full first:rounded-b"
                  />
                ) : null;
              })}
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-2 text-center text-[11px] text-ink-muted">
        {days.map((day) => (
          <span key={day.day} className="flex-1">
            {day.day.slice(5)}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs">
        {used.map((id) => (
          <span key={id} className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm" style={{ background: departments.get(id)?.color }} />
            {departments.get(id)?.name}
          </span>
        ))}
        <span className="flex items-center gap-1 text-ink-muted">
          <span className="w-4 border-t-2 border-dashed border-ink-muted/60" />
          Team plan
        </span>
      </div>
    </div>
  );
}
