import { addMonths, SCORECARD_STATUSES, type MeasureView, type ScorecardStatus } from '@geekos/shared';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, QueryView } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { toastError } from '@/lib/forms';
import { useCopyPrevious, useSaveScorecard, useScorecard } from './growthApi';
import { STATUS_LABELS, STATUS_TONES } from './scorecardLabels';

const monthName = (period: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${period}-01T00:00:00Z`),
  );

/** GOAL-01–02: the month's measures, the last four months, and editing for managers. */
export function ScorecardCard({ userId, month }: { userId: string; month: string }) {
  const [period, setPeriod] = useState(month);
  const scorecard = useScorecard(userId, period);
  const [editing, setEditing] = useState(false);
  const copy = useCopyPrevious(userId, period);
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">Scorecard · {monthName(period)}</h2>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          aria-label="Previous month"
          onClick={() => {
            setPeriod(addMonths(period, -1));
            setEditing(false);
          }}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next month"
          onClick={() => {
            setPeriod(addMonths(period, 1));
            setEditing(false);
          }}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
      <QueryView query={scorecard}>
        {(data) =>
          editing ? (
            <MeasuresEditor
              key={period}
              userId={userId}
              period={period}
              initial={data.measures}
              onDone={() => setEditing(false)}
            />
          ) : (
            <>
              {data.measures.length === 0 ? (
                <p className="text-sm text-ink-muted">No measures for this month.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.measures.map((measure, index) => (
                    <li key={index} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                      <span className="flex-1 font-medium">{measure.name}</span>
                      <span className="text-ink-muted">
                        {measure.actual ?? '—'} / {measure.target} {measure.unit}
                      </span>
                      <Badge tone={STATUS_TONES[measure.status]}>{STATUS_LABELS[measure.status]}</Badge>
                      {measure.note && <p className="w-full text-xs text-ink-muted">{measure.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                {data.history.map((row) => (
                  <span key={row.period} className="rounded-lg bg-canvas px-2 py-1">
                    {row.period.slice(5)}/{row.period.slice(2, 4)}:{' '}
                    {row.total ? `${row.onTrack}/${row.total} on track` : '—'}
                  </span>
                ))}
                {data.canEdit && (
                  <span className="ml-auto flex gap-2">
                    {data.measures.length === 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={copy.isPending}
                        onClick={() =>
                          copy.mutate(undefined, {
                            onSuccess: () => toast.success('Copied last month'),
                            onError: toastError,
                          })
                        }
                      >
                        Copy last month
                      </Button>
                    )}
                    <Button size="sm" onClick={() => setEditing(true)}>
                      Edit measures
                    </Button>
                  </span>
                )}
              </div>
            </>
          )
        }
      </QueryView>
    </Card>
  );
}

function MeasuresEditor({
  userId,
  period,
  initial,
  onDone,
}: {
  userId: string;
  period: string;
  initial: MeasureView[];
  onDone: () => void;
}) {
  const save = useSaveScorecard(userId, period);
  const [rows, setRows] = useState<MeasureView[]>(initial);
  const set = (index: number, patch: Partial<MeasureView>) =>
    setRows(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div
          key={index}
          className="grid gap-2 rounded-xl border border-line p-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]"
        >
          <Input
            aria-label="Measure"
            placeholder="Measure"
            value={row.name}
            onChange={(event) => set(index, { name: event.target.value })}
          />
          <Input
            aria-label="Target"
            placeholder="Target"
            value={row.target}
            onChange={(event) => set(index, { target: event.target.value })}
          />
          <Input
            aria-label="Actual"
            placeholder="Actual"
            value={row.actual ?? ''}
            onChange={(event) => set(index, { actual: event.target.value || null })}
          />
          <Select
            aria-label="Status"
            value={row.status}
            onChange={(event) => set(index, { status: event.target.value as ScorecardStatus })}
          >
            {SCORECARD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Remove measure"
            onClick={() => setRows(rows.filter((_, at) => at !== index))}
          >
            <X className="size-4" />
          </Button>
          <Input
            aria-label="Note"
            placeholder="Note"
            className="sm:col-span-5"
            value={row.note ?? ''}
            onChange={(event) => set(index, { note: event.target.value || null })}
          />
        </div>
      ))}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            setRows([
              ...rows,
              { name: '', target: '', actual: null, unit: null, status: 'on_track', note: null },
            ])
          }
        >
          <Plus className="size-4" /> Add measure
        </Button>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={onDone}>
          Cancel
        </Button>
        <Button
          size="sm"
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              { measures: rows.filter((row) => row.name.trim() && row.target.trim()) },
              { onSuccess: onDone, onError: toastError },
            )
          }
        >
          Save
        </Button>
      </div>
    </div>
  );
}
