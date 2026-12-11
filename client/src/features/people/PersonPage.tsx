import { ROLE_LABELS, toLocalDay, type OneOnOneView } from '@geekos/shared';
import { ArrowLeft, Award, ListPlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, EmptyState, QueryView } from '@/components/ui/Feedback';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Avatar, PageHeader, Stat } from '@/components/ui/Layout';
import { useLookups, useMe } from '@/lib/boot';
import { formatDay, formatMinutes, formatMoney } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useActionToTask, useDeleteOneOnOne, useOneOnOnes, useProfile, useSaveOneOnOne } from './growthApi';
import { useCompensation } from './peopleApi';
import { ScorecardCard } from './ScorecardCard';

/** A person's page (PPL-02): their work, scorecard, badges, 1:1s and growth path. */
export function PersonPage() {
  const { id = '' } = useParams();
  const me = useMe();
  const { people, sites, departments } = useLookups();
  const person = people.get(id);
  const profile = useProfile(id);
  const canSeePay = me.role === 'owner' || me.id === id;
  if (!person) return <EmptyState title="Person not found">They may have left the team.</EmptyState>;
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link to="/people" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> People
      </Link>
      <div className="flex items-center gap-3">
        <Avatar initials={person.initials} name={person.name} />
        <PageHeader
          title={person.name}
          subtitle={[
            person.title ?? ROLE_LABELS[person.role],
            person.departmentId ? departments.get(person.departmentId)?.name : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      </div>
      <QueryView query={profile}>
        {(data) => (
          <>
            {data.badges.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {data.badges.map((badge) => (
                  <Badge key={badge.key} tone="good">
                    <Award className="mr-1 inline size-3" />
                    {badge.label}
                  </Badge>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Done this month" value={String(data.doneThisMonth)} />
              <Stat label="Open tasks" value={String(data.openTasks)} />
              <Stat
                label="On time (90 days)"
                value={data.onTimePct === null ? '—' : `${data.onTimePct}%`}
                tone={data.onTimePct !== null && data.onTimePct < 70 ? 'warn' : undefined}
              />
              <Stat label="Check-in streak" value={`${data.checkinStreak} days`} />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <h2 className="mb-2 font-semibold">Mission</h2>
                <p className="text-sm">
                  {data.mission ?? <span className="text-ink-muted">Not written yet.</span>}
                </p>
                {data.responsibilities.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                    {data.responsibilities.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
                {data.sitesOwned.length > 0 && (
                  <p className="mt-3 text-sm text-ink-muted">
                    Owns {data.sitesOwned.map((siteId) => sites.get(siteId)?.domain).join(', ')}
                  </p>
                )}
              </Card>
              <Card>
                <h2 className="mb-2 font-semibold">Time by site this month</h2>
                {data.minutesBySite.length === 0 && (
                  <p className="text-sm text-ink-muted">No time logged yet.</p>
                )}
                <ul className="space-y-1 text-sm">
                  {data.minutesBySite.map((row) => (
                    <li key={row.siteId ?? 'none'} className="flex justify-between">
                      <span>{row.siteId ? sites.get(row.siteId)?.domain : 'No site'}</span>
                      <span className="text-ink-muted">{formatMinutes(row.minutes)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
            {(data.canEditScorecard || me.id === id || me.role === 'owner' || me.role === 'admin') && (
              <ScorecardCard userId={id} month={data.month} />
            )}
            {data.canSeeOneOnOnes && <OneOnOnes userId={id} />}
            {canSeePay && <GrowthPath userId={id} />}
          </>
        )}
      </QueryView>
    </div>
  );
}

function GrowthPath({ userId }: { userId: string }) {
  const compensation = useCompensation(userId, true);
  const data = compensation.data;
  if (!data) return null;
  return (
    <Card>
      <h2 className="mb-2 font-semibold">Growth path</h2>
      <p className="text-sm">
        {data.salary ? `Now ${formatMoney(data.salary.amount, data.salary.currency)}` : 'Salary not set'}
        {data.salaryCap && ` · up to ${formatMoney(data.salaryCap.amount, data.salaryCap.currency)}`}
        {data.capByDay && ` by ${formatDay(data.capByDay)}`}
      </p>
      {data.growthNote && <p className="mt-1 text-sm text-ink-muted">{data.growthNote}</p>}
      <p className="mt-2 text-xs text-ink-muted">Only you and the Owner can see this.</p>
    </Card>
  );
}

function OneOnOnes({ userId }: { userId: string }) {
  const me = useMe();
  const list = useOneOnOnes(userId, true);
  const toTask = useActionToTask();
  const remove = useDeleteOneOnOne();
  const [editing, setEditing] = useState<OneOnOneView | 'new' | null>(null);
  const canWrite = me.role === 'owner' || me.role === 'admin';
  return (
    <Card>
      <div className="mb-3 flex items-center">
        <h2 className="font-semibold">1:1 notes</h2>
        {canWrite && (
          <Button size="sm" className="ml-auto" onClick={() => setEditing('new')}>
            <Plus className="size-4" /> New 1:1
          </Button>
        )}
      </div>
      <QueryView query={list} empty={<p className="text-sm text-ink-muted">No 1:1 notes yet.</p>}>
        {(rows) => (
          <ul className="space-y-4">
            {rows.map((row) => (
              <li key={row.id} className="rounded-xl border border-line p-3">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{formatDay(row.metOnDay)}</span>
                  {row.nextOnDay && (
                    <span className="text-xs text-ink-muted">next {formatDay(row.nextOnDay)}</span>
                  )}
                  {row.canEdit && (
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setEditing(row)}>
                      Edit
                    </Button>
                  )}
                  {row.canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        window.confirm('Delete this 1:1 note?') &&
                        remove.mutate(row.id, { onError: toastError })
                      }
                    >
                      Delete
                    </Button>
                  )}
                </div>
                {row.goingWell && (
                  <p className="mt-2 text-sm">
                    <span className="font-semibold text-good">Going well: </span>
                    {row.goingWell}
                  </p>
                )}
                {row.toWorkOn && (
                  <p className="mt-1 text-sm">
                    <span className="font-semibold text-warn">To work on: </span>
                    {row.toWorkOn}
                  </p>
                )}
                {row.actions.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm">
                    {row.actions.map((action, index) => (
                      <li key={index} className="flex items-center gap-2">
                        <span className="flex-1">• {action.text}</span>
                        {action.taskId ? (
                          <Link
                            to={`/tasks/${action.taskId}`}
                            className="text-xs text-accent hover:underline"
                          >
                            Open task
                          </Link>
                        ) : (
                          row.canEdit && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                toTask.mutate(
                                  { id: row.id, index },
                                  { onSuccess: () => toast.success('Task created'), onError: toastError },
                                )
                              }
                            >
                              <ListPlus className="size-4" /> Make task
                            </Button>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryView>
      {editing && (
        <OneOnOneDialog
          userId={userId}
          row={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

function OneOnOneDialog({
  userId,
  row,
  onClose,
}: {
  userId: string;
  row?: OneOnOneView;
  onClose: () => void;
}) {
  const me = useMe();
  const save = useSaveOneOnOne(row?.id ?? null);
  const [metOnDay, setMet] = useState(row?.metOnDay ?? toLocalDay(new Date(), me.timeZone));
  const [goingWell, setWell] = useState(row?.goingWell ?? '');
  const [toWorkOn, setWork] = useState(row?.toWorkOn ?? '');
  const [actions, setActions] = useState(row?.actions.map((action) => action.text).join('\n') ?? '');
  const [nextOnDay, setNext] = useState(row?.nextOnDay ?? '');
  const submit = () => {
    const kept = new Map((row?.actions ?? []).map((action) => [action.text, action.taskId]));
    const list = actions
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text) => ({ text, taskId: kept.get(text) ?? null }));
    save.mutate(
      { userId, metOnDay, goingWell, toWorkOn, actions: list, nextOnDay: nextOnDay || null },
      { onSuccess: onClose, onError: toastError },
    );
  };
  return (
    <Dialog
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={row ? 'Edit 1:1' : 'New 1:1'}
      footer={
        <Button loading={save.isPending} onClick={submit}>
          Save
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Met on">
          {(props) => (
            <Input {...props} type="date" value={metOnDay} onChange={(event) => setMet(event.target.value)} />
          )}
        </Field>
        <Field label="Next 1:1">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={nextOnDay}
              onChange={(event) => setNext(event.target.value)}
            />
          )}
        </Field>
        <Field label="Going well" className="sm:col-span-2">
          {(props) => (
            <Textarea
              {...props}
              rows={3}
              value={goingWell}
              onChange={(event) => setWell(event.target.value)}
            />
          )}
        </Field>
        <Field label="To work on" className="sm:col-span-2">
          {(props) => (
            <Textarea
              {...props}
              rows={3}
              value={toWorkOn}
              onChange={(event) => setWork(event.target.value)}
            />
          )}
        </Field>
        <Field label="Agreed actions" hint="One per line. Each can become a task." className="sm:col-span-2">
          {(props) => (
            <Textarea
              {...props}
              rows={4}
              value={actions}
              onChange={(event) => setActions(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
