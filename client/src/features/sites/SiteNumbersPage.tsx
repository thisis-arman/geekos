import { addDays, SITE_HEALTH, type SiteHealth, type SiteWeeksView } from '@geekos/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, QueryView } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader, Tabs } from '@/components/ui/Layout';
import { useLookups } from '@/lib/boot';
import { formatDay } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { CsWeekTable } from './CsWeekTable';
import { HEALTH_LABELS } from './healthLabels';
import { useSaveSiteWeek, useSiteWeeks } from './sitesApi';
import { Sparkline } from './Sparkline';

/** SITE-01–04: weekly numbers per site, and the customer service week. */
export function SiteNumbersPage() {
  const [tab, setTab] = useState<'numbers' | 'cs'>('numbers');
  const [week, setWeek] = useState<string | undefined>();
  const view = useSiteWeeks(week);
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        title="Site numbers"
        subtitle="Sessions, orders and leads each week, and how customer service is going."
      />
      <Tabs
        label="Site number sections"
        tabs={[
          { value: 'numbers', label: 'Weekly numbers' },
          { value: 'cs', label: 'Customer service' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'cs' ? (
        <CsWeekTable />
      ) : (
        <QueryView query={view}>
          {(data) => (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Previous week"
                  onClick={() => setWeek(addDays(data.weekStartDay, -7))}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <span className="font-semibold">
                  Week of {formatDay(data.weekStartDay, { withYear: true })}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Next week"
                  onClick={() => setWeek(addDays(data.weekStartDay, 7))}
                >
                  <ChevronRight className="size-4" />
                </Button>
                <Badge tone={data.filled === data.total ? 'good' : 'warn'}>
                  {data.filled} of {data.total} filled
                </Badge>
              </div>
              <Card className="p-0">
                <ul className="divide-y divide-line">
                  {data.rows.map((row) => (
                    <SiteRow
                      key={`${row.siteId}-${data.weekStartDay}`}
                      row={row}
                      weekStartDay={data.weekStartDay}
                    />
                  ))}
                </ul>
              </Card>
            </>
          )}
        </QueryView>
      )}
    </div>
  );
}

function Change({ now, before }: { now: number | null | undefined; before: number | null | undefined }) {
  if (now === null || now === undefined || before === null || before === undefined) return null;
  const diff = now - before;
  if (!diff) return <span className="text-xs text-ink-muted">±0</span>;
  return (
    <span className={`text-xs ${diff > 0 ? 'text-good' : 'text-bad'}`}>
      {diff > 0 ? '+' : ''}
      {diff}
    </span>
  );
}

function SiteRow({ row, weekStartDay }: { row: SiteWeeksView['rows'][number]; weekStartDay: string }) {
  const { sites } = useLookups();
  const save = useSaveSiteWeek();
  const [form, setForm] = useState({
    sessions: row.week?.sessions?.toString() ?? '',
    orders: row.week?.orders?.toString() ?? '',
    leads: row.week?.leads?.toString() ?? '',
    note: row.week?.note ?? '',
    health: row.health,
  });
  const num = (value: string) => (value === '' ? null : Math.max(0, Math.round(Number(value))));
  const site = sites.get(row.siteId);
  return (
    <li className="grid items-center gap-3 px-4 py-3 lg:grid-cols-[1.2fr_3.4fr_auto]">
      <div className="min-w-0">
        <Link to={`/sites/${row.siteId}`} className="block truncate font-semibold hover:underline">
          {site?.domain ?? '—'}
        </Link>
        <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
          <Sparkline
            values={row.trend.map((week) => week.orders)}
            color="#1a47d6"
            label="Orders, last 12 weeks"
          />
          <Sparkline
            values={row.trend.map((week) => week.leads)}
            color="#16a34a"
            label="Leads, last 12 weeks"
          />
          {!row.week && <Badge tone="warn">Missing</Badge>}
        </div>
      </div>
      {row.canEnter ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_8.5rem_1.5fr]">
          {(['sessions', 'orders', 'leads'] as const).map((key) => (
            <label key={key} className="text-xs text-ink-muted">
              <span className="flex justify-between capitalize">
                {key} <Change now={row.week?.[key]} before={row.previous?.[key]} />
              </span>
              <Input
                type="number"
                min={0}
                inputMode="numeric"
                value={form[key]}
                onChange={(event) => setForm({ ...form, [key]: event.target.value })}
              />
            </label>
          ))}
          <label className="text-xs text-ink-muted">
            Health
            <Select
              value={form.health}
              onChange={(event) => setForm({ ...form, health: event.target.value as SiteHealth })}
            >
              {SITE_HEALTH.map((health) => (
                <option key={health} value={health}>
                  {HEALTH_LABELS[health]}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-xs text-ink-muted">
            Note
            <Input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </label>
        </div>
      ) : (
        <div className="flex flex-wrap gap-4 text-sm">
          {(['sessions', 'orders', 'leads'] as const).map((key) => (
            <span key={key}>
              <span className="text-ink-muted capitalize">{key} </span>
              <span className="font-semibold">{row.week?.[key] ?? '—'}</span>{' '}
              <Change now={row.week?.[key]} before={row.previous?.[key]} />
            </span>
          ))}
          <Badge>{HEALTH_LABELS[row.health]}</Badge>
        </div>
      )}
      {row.canEnter && (
        <Button
          size="sm"
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              {
                siteId: row.siteId,
                input: {
                  weekStartDay,
                  sessions: num(form.sessions),
                  orders: num(form.orders),
                  leads: num(form.leads),
                  note: form.note.trim() || null,
                  health: form.health,
                },
              },
              { onSuccess: () => toast.success(`Saved ${site?.domain ?? ''}`), onError: toastError },
            )
          }
        >
          Save
        </Button>
      )}
    </li>
  );
}
