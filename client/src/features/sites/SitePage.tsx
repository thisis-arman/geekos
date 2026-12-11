import { ArrowLeft, FileText } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Card } from '@/components/ui/Card';
import { Badge, QueryView } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/Layout';
import { useLookups, useMe } from '@/lib/boot';
import { formatDateTime, formatDay, formatMinutes } from '@/lib/format';
import { HEALTH_LABELS } from './healthLabels';
import { useSitePage } from './sitesApi';

/** SITE-05: one site's numbers, hours and tasks. */
export function SitePage() {
  const { id = '' } = useParams();
  const me = useMe();
  const { sites } = useLookups();
  const page = useSitePage(id);
  const site = sites.get(id);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link to="/sites" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Site numbers
      </Link>
      <PageHeader title={site?.domain ?? 'Site'} subtitle="Numbers, hours and work on this site." />
      <QueryView query={page}>
        {(data) => {
          const max = Math.max(1, ...data.minutesByWeek.map((week) => week.minutes));
          return (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={data.health === 'on_track' ? 'good' : 'warn'}>
                  {HEALTH_LABELS[data.health]}
                </Badge>
                {me.role !== 'member' && (
                  <Link
                    to={`/reports/client/${id}`}
                    className="ml-auto inline-flex items-center gap-1 text-sm text-accent hover:underline"
                  >
                    <FileText className="size-4" /> Monthly client report
                  </Link>
                )}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <h2 className="mb-3 font-semibold">Hours per week</h2>
                  <div className="flex h-28 items-end gap-1">
                    {data.minutesByWeek.map((week) => (
                      <div
                        key={week.weekStartDay}
                        className="flex-1 rounded-t bg-accent/70"
                        style={{ height: `${(week.minutes / max) * 100}%` }}
                        title={`${formatDay(week.weekStartDay)}: ${formatMinutes(week.minutes)}`}
                      />
                    ))}
                  </div>
                </Card>
                <Card>
                  <h2 className="mb-2 font-semibold">Open tasks</h2>
                  {data.openTasks.length === 0 && <p className="text-sm text-ink-muted">Nothing open.</p>}
                  <ul className="space-y-1 text-sm">
                    {data.openTasks.map((task) => (
                      <li key={task.id}>
                        <Link to={`/tasks/${task.id}`} className="hover:underline">
                          <span className="font-mono text-ink-muted">{task.code}</span> {task.title}
                        </Link>
                        {task.dueDay && <span className="text-ink-muted"> · {formatDay(task.dueDay)}</span>}
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
              <Card>
                <h2 className="mb-2 font-semibold">Weekly numbers</h2>
                {data.history.length === 0 ? (
                  <p className="text-sm text-ink-muted">No numbers yet.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-ink-muted">
                        <th className="py-1 font-medium">Week</th>
                        <th className="text-right font-medium">Sessions</th>
                        <th className="text-right font-medium">Orders</th>
                        <th className="text-right font-medium">Leads</th>
                        <th className="pl-4 font-medium">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.history.map((week) => (
                        <tr key={week.weekStartDay}>
                          <td className="py-1">{formatDay(week.weekStartDay, { withYear: true })}</td>
                          <td className="text-right">{week.sessions ?? '—'}</td>
                          <td className="text-right">{week.orders ?? '—'}</td>
                          <td className="text-right">{week.leads ?? '—'}</td>
                          <td className="pl-4 text-ink-muted">{week.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>
              <Card>
                <h2 className="mb-2 font-semibold">Recently finished</h2>
                <ul className="space-y-1 text-sm">
                  {data.doneTasks.map((task) => (
                    <li key={task.id}>
                      <Link to={`/tasks/${task.id}`} className="hover:underline">
                        <span className="font-mono text-ink-muted">{task.code}</span> {task.title}
                      </Link>
                      <span className="text-ink-muted"> · {formatDateTime(task.doneAt, me.timeZone)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </>
          );
        }}
      </QueryView>
    </div>
  );
}
