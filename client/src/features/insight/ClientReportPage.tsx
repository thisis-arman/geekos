import { addMonths, monthOf, toLocalDay } from '@geekos/shared';
import { ArrowLeft, ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { QueryView } from '@/components/ui/Feedback';
import { PageHeader, Stat } from '@/components/ui/Layout';
import { useLookups, useMe } from '@/lib/boot';
import { formatDay, formatMinutes, formatMonth } from '@/lib/format';
import { useClientReport } from './insightApi';

/** REP-06: a month's work for one client site, laid out to print as a PDF. */
export function ClientReportPage() {
  const { siteId = '' } = useParams();
  const me = useMe();
  const { sites, people } = useLookups();
  const [month, setMonth] = useState(monthOf(toLocalDay(new Date(), me.timeZone)));
  const report = useClientReport(siteId, month);
  const site = sites.get(siteId);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link to="/reports" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
          <ArrowLeft className="size-4" /> Reports
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          aria-label="Previous month"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next month"
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ChevronRight className="size-4" />
        </Button>
        <Button variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer className="size-4" /> PDF
        </Button>
      </div>
      <PageHeader
        title={site?.domain ?? 'Client report'}
        subtitle={`Monthly report · ${formatMonth(month)}`}
      />
      <QueryView query={report}>
        {(data) => (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Hours of work" value={formatMinutes(data.minutes)} />
              <Stat label="Tasks finished" value={String(data.done.length)} />
            </div>
            {data.numbers.length > 0 && (
              <Card>
                <h2 className="mb-2 font-semibold">Numbers</h2>
                <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  {data.numbers.map((row) => (
                    <div key={row.label}>
                      <dt className="text-ink-muted">{row.label}</dt>
                      <dd className="font-semibold">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            )}
            <Card>
              <h2 className="mb-2 font-semibold">Work finished</h2>
              {data.done.length === 0 && (
                <p className="text-sm text-ink-muted">No tasks finished this month.</p>
              )}
              <ul className="divide-y divide-line text-sm">
                {data.done.map((task) => (
                  <li key={task.id} className="flex gap-3 py-1.5">
                    <span className="font-mono text-ink-muted">{formatDay(task.doneDay)}</span>
                    <span>{task.title}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-2 font-semibold">Team</h2>
              <ul className="space-y-1 text-sm">
                {data.byPerson.map((row) => (
                  <li key={row.userId} className="flex justify-between">
                    <span>{people.get(row.userId)?.name ?? 'Former teammate'}</span>
                    <span className="font-mono">{formatMinutes(row.minutes)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </QueryView>
    </div>
  );
}
