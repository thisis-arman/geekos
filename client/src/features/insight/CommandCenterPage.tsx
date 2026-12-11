import { Link } from 'react-router';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge, QueryView } from '@/components/ui/Feedback';
import { Avatar, PageHeader, Stat } from '@/components/ui/Layout';
import { useLookups } from '@/lib/boot';
import { formatMinutes } from '@/lib/format';
import { HoursChart } from './HoursChart';
import { useCommandCenter, type InsightFilters } from './insightApi';
import { InsightFilterBar } from './InsightFilters';

const DAY_KIND_LABELS = { work: '', off: 'Day off', holiday: 'Holiday', leave: 'On leave' } as const;

/** CMD-01–02: the Owner's (and each Lead's) view of how the week is going. */
export function CommandCenterPage() {
  const [filters, setFilters] = useState<InsightFilters>({});
  const view = useCommandCenter(filters);
  const { people, departments } = useLookups();
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title="Command Center"
        subtitle="Hours, delivery and who is doing what. Refreshes every minute."
      />
      <InsightFilterBar value={filters} onChange={setFilters} />
      <QueryView query={view}>
        {(data) => {
          const pct = data.totals.planMinutes
            ? Math.round((data.totals.loggedMinutes / data.totals.planMinutes) * 100)
            : null;
          return (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Stat
                  label="Hours vs plan"
                  value={`${formatMinutes(data.totals.loggedMinutes)}${pct === null ? '' : ` · ${pct}%`}`}
                  tone={pct !== null && pct < 70 ? 'warn' : undefined}
                />
                <Stat label="Done / due" value={`${data.totals.done} / ${data.totals.due}`} />
                <Stat
                  label="Overdue"
                  value={String(data.totals.overdue)}
                  tone={data.totals.overdue ? 'bad' : 'good'}
                />
                <Stat
                  label="Waiting for review"
                  value={
                    <Link to="/review" className="hover:underline">
                      {data.totals.waitingReview}
                      {data.totals.staleReview > 0 && (
                        <span className="ml-1 text-sm text-warn">({data.totals.staleReview} over 24 h)</span>
                      )}
                    </Link>
                  }
                />
                <Stat
                  label="Sites on track"
                  value={`${data.sites.on_track} / ${Object.values(data.sites).reduce((sum, value) => sum + value, 0)}`}
                  tone={data.sites.behind ? 'warn' : undefined}
                />
              </div>
              {data.companyTarget && (
                <Card>
                  <p className="text-xs font-medium text-ink-muted">Company target</p>
                  <p className="text-lg font-semibold">
                    {data.companyTarget.current} → {data.companyTarget.target}
                  </p>
                  {data.companyTarget.note && (
                    <p className="text-sm text-ink-muted">{data.companyTarget.note}</p>
                  )}
                </Card>
              )}
              <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
                <Card>
                  <h2 className="mb-3 font-semibold">Hours by department</h2>
                  <HoursChart days={data.hoursByDay} />
                </Card>
                <Card>
                  <h2 className="mb-3 font-semibold">Departments</h2>
                  <ul className="divide-y divide-line text-sm">
                    {data.departments.map((row) => (
                      <li key={row.departmentId} className="flex flex-wrap items-center gap-2 py-2">
                        <span
                          className="size-2.5 rounded-sm"
                          style={{ background: departments.get(row.departmentId)?.color }}
                        />
                        <Link to={`/boards/${row.departmentId}`} className="font-medium hover:underline">
                          {departments.get(row.departmentId)?.name}
                        </Link>
                        <span className="ml-auto text-ink-muted">
                          {formatMinutes(row.loggedMinutes)} / {formatMinutes(row.planMinutes)}
                        </span>
                        <span className="w-full text-xs text-ink-muted">
                          {row.open} open · {row.overdue} overdue · {row.waitingReview} in review
                        </span>
                        {row.needsAttention && (
                          <Badge tone="warn">Needs attention: {row.reasons.join(', ')}</Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
              <Card>
                <h2 className="mb-3 font-semibold">Team now</h2>
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {data.teamNow.map((row) => {
                    const person = people.get(row.userId);
                    if (!person) return null;
                    return (
                      <li
                        key={row.userId}
                        className="flex items-center gap-3 rounded-xl border border-line px-3 py-2"
                      >
                        <Avatar initials={person.initials} name={person.name} />
                        <div className="min-w-0 flex-1 text-sm">
                          <Link
                            to={`/people/${row.userId}`}
                            className="block truncate font-medium hover:underline"
                          >
                            {person.name}
                          </Link>
                          <span className="block truncate text-xs text-ink-muted">
                            {row.timer ? (
                              <Link to={`/tasks/${row.timer.taskId}`} className="text-good hover:underline">
                                ● {row.timer.code} · {row.timer.title}
                              </Link>
                            ) : (
                              DAY_KIND_LABELS[row.dayKind] || 'No timer running'
                            )}
                          </span>
                        </div>
                        <div className="text-right text-xs">
                          <span className="block font-mono">{formatMinutes(row.todayMinutes)}</span>
                          {row.dayKind === 'work' && !row.checkedIn && (
                            <span className="text-warn">No check-in</span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </>
          );
        }}
      </QueryView>
    </div>
  );
}
