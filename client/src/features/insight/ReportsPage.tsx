import { toLocalDay, type LocalDay, type ReportView } from '@geekos/shared';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { QueryView } from '@/components/ui/Feedback';
import { Select } from '@/components/ui/Field';
import { PageHeader, Stat } from '@/components/ui/Layout';
import { useBoot, useLookups, useMe } from '@/lib/boot';
import { formatDay, formatMinutes, formatMoney } from '@/lib/format';
import { insightParams, useReport, type InsightFilters } from './insightApi';
import { InsightFilterBar } from './InsightFilters';
import { periodRange, shiftAnchor, type PeriodKind } from './period';

/** REP-01–05: a report for a week, a month or any range; print it for a PDF. */
export function ReportsPage() {
  const me = useMe();
  const boot = useBoot();
  const [kind, setKind] = useState<PeriodKind>('week');
  const [anchor, setAnchor] = useState<LocalDay>(toLocalDay(new Date(), me.timeZone));
  const [custom, setCustom] = useState<InsightFilters>({});
  const filters: InsightFilters =
    kind === 'custom'
      ? custom
      : { ...periodRange(kind, anchor, boot.settings.weekendDays), departmentId: custom.departmentId };
  const report = useReport(filters);
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title="Reports"
        subtitle={
          filters.from && filters.to
            ? `${formatDay(filters.from)} – ${formatDay(filters.to, { withYear: true })}`
            : 'Last 7 days'
        }
      />
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Select
          aria-label="Period"
          className="w-auto"
          value={kind}
          onChange={(event) => setKind(event.target.value as PeriodKind)}
        >
          <option value="week">Week</option>
          <option value="month">Month</option>
          <option value="custom">Custom range</option>
        </Select>
        {kind === 'custom' ? (
          <InsightFilterBar value={custom} onChange={setCustom} />
        ) : (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous"
              onClick={() => setAnchor(shiftAnchor(kind, anchor, -1))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next"
              onClick={() => setAnchor(shiftAnchor(kind, anchor, 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
            <InsightFilterBar
              dates={false}
              value={{ departmentId: custom.departmentId }}
              onChange={(next) => setCustom({ ...custom, departmentId: next.departmentId })}
            />
          </>
        )}
        <span className="ml-auto flex gap-2">
          <a href={`/api/v1/insight/time-entries.csv?${insightParams(filters)}`} download>
            <Button variant="secondary" size="sm">
              <Download className="size-4" /> CSV
            </Button>
          </a>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="size-4" /> PDF
          </Button>
        </span>
      </div>
      <QueryView query={report}>{(data) => <ReportBody data={data} />}</QueryView>
    </div>
  );
}

function ReportBody({ data }: { data: ReportView }) {
  const { people, departments, sites } = useLookups();
  const { kpis } = data;
  const capacityPct = kpis.capacityMinutes
    ? Math.round((kpis.loggedMinutes / kpis.capacityMinutes) * 100)
    : null;
  const max = Math.max(1, ...data.timesheet.flatMap((row) => row.minutes));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Hours vs capacity"
          value={`${formatMinutes(kpis.loggedMinutes)}${capacityPct === null ? '' : ` · ${capacityPct}%`}`}
        />
        <Stat label="Finished / due" value={`${kpis.done} / ${kpis.due}`} />
        <Stat label="On time" value={kpis.onTimePct === null ? '—' : `${kpis.onTimePct}%`} />
        <Stat
          label="Average day"
          value={kpis.averageDayMinutes === null ? '—' : formatMinutes(kpis.averageDayMinutes)}
        />
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">Timesheet</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-ink-muted">
                <th className="py-1 pr-2 text-left font-medium">Person</th>
                {data.buckets.map((bucket) => (
                  <th key={bucket.from} className="px-1 py-1 font-medium">
                    {bucket.label}
                  </th>
                ))}
                <th className="pl-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.timesheet.map((row) => (
                <tr key={row.userId}>
                  <td className="truncate py-1 pr-2 text-sm">
                    {people.get(row.userId)?.name ?? 'Former teammate'}
                  </td>
                  {row.minutes.map((minutes, index) => (
                    <td key={index} className="px-0.5 py-0.5">
                      <div
                        className="rounded px-1 py-1 text-center font-mono"
                        style={{
                          background: minutes
                            ? `rgb(26 71 214 / ${0.12 + (minutes / max) * 0.75})`
                            : 'transparent',
                          color: minutes / max > 0.5 ? 'white' : undefined,
                        }}
                        title={formatMinutes(minutes)}
                      >
                        {minutes ? (minutes / 60).toFixed(1) : '·'}
                      </div>
                    </td>
                  ))}
                  <td className="pl-2 text-right font-mono text-sm">{formatMinutes(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.timesheet.length === 0 && (
            <p className="text-sm text-ink-muted">No time logged in this range.</p>
          )}
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        <Breakdown
          title="By department"
          rows={data.byDepartment.map((row) => ({
            key: row.departmentId,
            label: departments.get(row.departmentId)?.name ?? '—',
            minutes: row.minutes,
          }))}
        />
        <Breakdown
          title="By person"
          rows={data.byPerson.map((row) => ({
            key: row.userId,
            label: people.get(row.userId)?.name ?? 'Former teammate',
            minutes: row.minutes,
          }))}
        />
        <Breakdown
          title="By site"
          rows={data.bySite.map((row) => ({
            key: row.siteId ?? 'none',
            label: row.siteId ? (
              <Link to={`/reports/client/${row.siteId}`} className="hover:underline">
                {sites.get(row.siteId)?.domain ?? '—'}
              </Link>
            ) : (
              'No site'
            ),
            minutes: row.minutes,
            extra: row.cost
              ? formatMoney(row.cost.amount, row.cost.currency as Parameters<typeof formatMoney>[1])
              : undefined,
          }))}
        />
      </div>
    </>
  );
}

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: { key: string; label: React.ReactNode; minutes: number; extra?: string }[];
}) {
  const total = rows.reduce((sum, row) => sum + row.minutes, 0) || 1;
  return (
    <Card>
      <h2 className="mb-2 font-semibold">{title}</h2>
      <ul className="space-y-2 text-sm">
        {rows.map((row) => (
          <li key={row.key}>
            <div className="flex justify-between gap-2">
              <span className="truncate">{row.label}</span>
              <span className="font-mono text-ink-muted">
                {formatMinutes(row.minutes)}
                {row.extra && ` · ${row.extra}`}
              </span>
            </div>
            <div className="mt-1 h-1.5 rounded bg-canvas">
              <div
                className="h-full rounded bg-accent"
                style={{ width: `${(row.minutes / total) * 100}%` }}
              />
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="text-ink-muted">Nothing yet.</li>}
      </ul>
    </Card>
  );
}
