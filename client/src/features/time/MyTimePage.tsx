import { addDays, toLocalDay, type TimeEntryView } from '@geekos/shared';
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, QueryView } from '@/components/ui/Feedback';
import { Field, Input } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/Layout';
import { useMe } from '@/lib/boot';
import { formatDay, formatMinutes, formatTime } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { PunchCard } from './PunchCard';
import {
  useConfirmEntry,
  useDeleteEntry,
  useEntriesNeedingCheck,
  useTimeEntries,
  useUpdateEntry,
} from './timeApi';

/** A person's time for one day: punch card, entries, and corrections (TIME-05–07). */
export function MyTimePage() {
  const me = useMe();
  const today = toLocalDay(new Date(), me.timeZone);
  const [day, setDay] = useState(today);
  const entries = useTimeEntries({ from: day, to: day });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="My time" subtitle="What you logged, hour by hour." />
      <ForgottenTimerCard />
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Previous day"
          onClick={() => setDay(addDays(day, -1))}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span className="min-w-32 text-center font-semibold">{day === today ? 'Today' : formatDay(day)}</span>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Next day"
          disabled={day >= today}
          onClick={() => setDay(addDays(day, 1))}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
      <QueryView query={entries}>
        {(list) => (
          <>
            <Card>
              <PunchCard day={day} entries={list} timeZone={me.timeZone} />
            </Card>
            {list.length === 0 ? (
              <EmptyState title="Nothing logged on this day" />
            ) : (
              <EntryList entries={list} />
            )}
          </>
        )}
      </QueryView>
    </div>
  );
}

/** PLUS-04: timers the system stopped; the person confirms or fixes the hours. */
export function ForgottenTimerCard() {
  const needing = useEntriesNeedingCheck();
  const confirm = useConfirmEntry();
  const [editing, setEditing] = useState<TimeEntryView | null>(null);
  const entries = needing.data ?? [];
  if (entries.length === 0) return null;
  return (
    <Card className="border-warn/40 bg-warn/5">
      <h2 className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-4 text-warn" /> A timer was left running. Are these hours right?
      </h2>
      <ul className="mt-2 divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <span className="flex-1">
              <Link to={`/tasks/${entry.taskId}`} className="font-medium hover:underline">
                {entry.task?.code}
              </Link>{' '}
              · {formatDay(entry.localDay)} · {formatMinutes(entry.minutes)}
              <span className="text-ink-muted">
                {' '}
                (stopped {entry.stopReason === 'idle' ? 'when you went idle' : 'automatically'})
              </span>
            </span>
            <Button size="sm" variant="secondary" onClick={() => setEditing(entry)}>
              Fix
            </Button>
            <Button
              size="sm"
              loading={confirm.isPending && confirm.variables === entry.id}
              onClick={() => confirm.mutate(entry.id, { onError: toastError })}
            >
              Right
            </Button>
          </li>
        ))}
      </ul>
      {editing && <EditEntryDialog entry={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function EntryList({ entries }: { entries: TimeEntryView[] }) {
  const me = useMe();
  const [editing, setEditing] = useState<TimeEntryView | null>(null);
  return (
    <Card className="p-0">
      <ul className="divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <span className="w-28 shrink-0 text-ink-muted">
              {entry.startedAt && entry.endedAt
                ? `${formatTime(entry.startedAt, me.timeZone)}–${formatTime(entry.endedAt, me.timeZone)}`
                : 'Logged'}
            </span>
            <Link to={`/tasks/${entry.taskId}`} className="min-w-0 flex-1 truncate hover:underline">
              <span className="font-mono text-xs text-ink-muted">{entry.task?.code}</span> {entry.task?.title}
              {entry.note && <span className="text-ink-muted"> · {entry.note}</span>}
            </Link>
            <span className="font-semibold tabular-nums">{formatMinutes(entry.minutes)}</span>
            {entry.canEdit ? (
              <Button variant="ghost" size="sm" onClick={() => setEditing(entry)}>
                Edit
              </Button>
            ) : (
              <span className="w-14 text-xs text-ink-muted">Locked</span>
            )}
          </li>
        ))}
      </ul>
      {editing && <EditEntryDialog entry={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

/** TIME-06: after the lock, Owner and Admin edit with a reason. */
export function EditEntryDialog({ entry, onClose }: { entry: TimeEntryView; onClose: () => void }) {
  const me = useMe();
  const update = useUpdateEntry();
  const remove = useDeleteEntry();
  const [minutes, setMinutes] = useState(String(entry.minutes));
  const [day, setDay] = useState(entry.localDay);
  const [note, setNote] = useState(entry.note ?? '');
  const [reason, setReason] = useState('');
  const reasonNeeded = entry.locked || entry.userId !== me.id;
  const done = (message: string) => () => {
    toast.success(message);
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Time on ${entry.task?.code ?? 'task'}`}
      footer={
        <>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() =>
              remove.mutate(
                { id: entry.id, reason: reason || undefined },
                { onSuccess: done('Entry removed.'), onError: toastError },
              )
            }
          >
            Remove
          </Button>
          <Button
            loading={update.isPending}
            onClick={() =>
              update.mutate(
                {
                  id: entry.id,
                  minutes: Number(minutes),
                  localDay: day,
                  note: note || null,
                  reason: reason || undefined,
                },
                { onSuccess: done('Entry saved.'), onError: toastError },
              )
            }
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Minutes">
          {(props) => (
            <Input
              {...props}
              type="number"
              min="1"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          )}
        </Field>
        <Field label="Day">
          {(props) => (
            <Input {...props} type="date" value={day} onChange={(event) => setDay(event.target.value)} />
          )}
        </Field>
        <Field label="Note" className="sm:col-span-2">
          {(props) => <Input {...props} value={note} onChange={(event) => setNote(event.target.value)} />}
        </Field>
        {reasonNeeded && (
          <Field label="Reason for the change" hint="Saved in the activity log." className="sm:col-span-2">
            {(props) => (
              <Input {...props} value={reason} onChange={(event) => setReason(event.target.value)} />
            )}
          </Field>
        )}
      </div>
    </Dialog>
  );
}
