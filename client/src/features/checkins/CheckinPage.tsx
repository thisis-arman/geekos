import { addDays, type AttendanceRow, type DayKind, type FeedRow, type MyCheckinView } from '@geekos/shared';
import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, QueryView } from '@/components/ui/Feedback';
import { Field, Select, Textarea } from '@/components/ui/Field';
import { Avatar, PageHeader, Tabs } from '@/components/ui/Layout';
import { useBoot, useLookups, useMe } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { formatDay, formatMinutes, formatRelative } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useAttendance, useFeed, useMyCheckin, useSaveCheckin } from './checkinsApi';

type View = 'checkin' | 'team' | 'week';

/** Check-in, team feed and attendance (CHK-01–03, ATT-01–02). */
export function CheckinPage() {
  const [view, setView] = useState<View>('checkin');
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="Check-in" subtitle="Two minutes a day keeps everyone in sync." />
      <Tabs
        label="Check-in view"
        value={view}
        onChange={setView}
        tabs={[
          { value: 'checkin', label: 'My check-in' },
          { value: 'team', label: 'Team feed' },
          { value: 'week', label: 'This week' },
        ]}
      />
      {view === 'checkin' && <MyCheckin />}
      {view === 'team' && <TeamFeed />}
      {view === 'week' && <WeekGrid />}
    </div>
  );
}

function MyCheckin() {
  const query = useMyCheckin();
  return (
    <QueryView query={query}>
      {(data) => <CheckinForm key={data.checkin?.submittedAt ?? 'draft'} data={data} />}
    </QueryView>
  );
}

function CheckinForm({ data }: { data: MyCheckinView }) {
  const save = useSaveCheckin();
  const [doneText, setDone] = useState(data.checkin?.doneText ?? data.draft.doneText);
  const [todayText, setToday] = useState(data.checkin?.todayText ?? data.draft.todayText);
  const [blockers, setBlockers] = useState(data.checkin?.blockers ?? '');
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">{formatDay(data.day)}</h2>
        {data.checkin ? <Badge tone="good">Sent</Badge> : <Badge tone="warn">Not sent yet</Badge>}
        {data.dayKind !== 'work' && <Badge>{data.dayKind === 'leave' ? 'On leave' : 'Day off'}</Badge>}
        <span className="ml-auto flex items-center gap-1 text-sm font-semibold">
          <Flame className="size-4 text-warn" /> {data.streak} day streak
        </span>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            { doneText, todayText, blockers },
            {
              onSuccess: () => toast.success(data.checkin ? 'Check-in updated' : 'Check-in sent'),
              onError: toastError,
            },
          );
        }}
      >
        <Field label="Done yesterday" hint="Filled in from the time you logged. Edit freely.">
          {(props) => (
            <Textarea
              {...props}
              rows={4}
              value={doneText}
              onChange={(event) => setDone(event.target.value)}
            />
          )}
        </Field>
        <Field label="Today" hint="Filled in from your tasks for today.">
          {(props) => (
            <Textarea
              {...props}
              rows={4}
              required
              value={todayText}
              onChange={(event) => setToday(event.target.value)}
            />
          )}
        </Field>
        <Field label="Anything blocking you?">
          {(props) => (
            <Textarea
              {...props}
              rows={2}
              value={blockers}
              onChange={(event) => setBlockers(event.target.value)}
            />
          )}
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending} disabled={!todayText.trim()}>
            {data.checkin ? 'Update check-in' : 'Send check-in'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function DepartmentFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const boot = useBoot();
  return (
    <Select
      aria-label="Department"
      className="w-auto"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">All departments</option>
      {boot.departments
        .filter((department) => !department.archived)
        .map((department) => (
          <option key={department.id} value={department.id}>
            {department.name}
          </option>
        ))}
    </Select>
  );
}

const KIND_LABEL: Record<Exclude<DayKind, 'work'>, string> = {
  off: 'Day off',
  holiday: 'Holiday',
  leave: 'On leave',
};

function TeamFeed() {
  const me = useMe();
  const [departmentId, setDepartmentId] = useState(me.departmentId ?? '');
  const feed = useFeed(undefined, departmentId);
  return (
    <div className="space-y-3">
      <DepartmentFilter value={departmentId} onChange={setDepartmentId} />
      <QueryView query={feed}>
        {(rows) => {
          const sent = rows.filter((row) => row.checkin);
          const missing = rows.filter((row) => !row.checkin && row.dayKind === 'work');
          const away = rows.filter((row) => !row.checkin && row.dayKind !== 'work');
          return (
            <>
              {missing.length > 0 && <NamesStrip title="Not checked in yet" rows={missing} />}
              {away.length > 0 && <NamesStrip title="Away today" rows={away} />}
              <div className="grid gap-3 md:grid-cols-2">
                {sent.map((row) => (
                  <FeedCard key={row.userId} row={row} />
                ))}
              </div>
            </>
          );
        }}
      </QueryView>
    </div>
  );
}

function NamesStrip({ title, rows }: { title: string; rows: FeedRow[] }) {
  const { people } = useLookups();
  return (
    <Card className="flex flex-wrap items-center gap-2 py-3">
      <span className="text-sm font-semibold">{title}</span>
      {rows.map((row) => (
        <Badge key={row.userId}>
          {people.get(row.userId)?.name}
          {row.dayKind !== 'work' && ` · ${KIND_LABEL[row.dayKind]}`}
        </Badge>
      ))}
    </Card>
  );
}

function FeedCard({ row }: { row: FeedRow }) {
  const me = useMe();
  const person = useLookups().people.get(row.userId);
  if (!row.checkin) return null;
  return (
    <Card className={cn(row.checkin.blockers && 'border-bad/40')}>
      <div className="mb-2 flex items-center gap-2">
        {person && <Avatar initials={person.initials} name={person.name} size="sm" />}
        <span className="font-semibold">{person?.name}</span>
        <span className="ml-auto text-xs text-ink-muted">
          {formatMinutes(row.minutesYesterday)} logged ·{' '}
          {formatRelative(row.checkin.submittedAt, me.timeZone)}
        </span>
      </div>
      {row.checkin.doneText && <Section label="Done">{row.checkin.doneText}</Section>}
      <Section label="Today">{row.checkin.todayText}</Section>
      {row.checkin.blockers && (
        <Section label="Blocked" bad>
          {row.checkin.blockers}
        </Section>
      )}
    </Card>
  );
}

function Section({ label, children, bad }: { label: string; children: string; bad?: boolean }) {
  return (
    <div className="mt-2">
      <p className={cn('text-xs font-semibold uppercase', bad ? 'text-bad' : 'text-ink-muted')}>{label}</p>
      <p className="text-sm whitespace-pre-wrap">{children}</p>
    </div>
  );
}

const CELL_TEXT: Record<Exclude<DayKind, 'work'>, string> = { off: 'off', holiday: 'H', leave: 'L' };

function WeekGrid() {
  const me = useMe();
  const [weekStart, setWeekStart] = useState<string | undefined>(undefined);
  const [departmentId, setDepartmentId] = useState('');
  const grid = useAttendance(weekStart, departmentId);
  const canFilter = me.role === 'owner' || me.role === 'admin';
  return (
    <QueryView query={grid}>
      {(data) => (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Previous week"
              onClick={() => setWeekStart(addDays(data.weekStart, -7))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="text-sm font-medium">Week of {formatDay(data.weekStart)}</span>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Next week"
              onClick={() => setWeekStart(addDays(data.weekStart, 7))}
            >
              <ChevronRight className="size-4" />
            </Button>
            {canFilter && <DepartmentFilter value={departmentId} onChange={setDepartmentId} />}
          </div>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-muted">
                  <th className="px-3 py-2 font-medium">Person</th>
                  {data.days.map((day) => (
                    <th
                      key={day}
                      className={cn('px-2 py-2 text-center font-medium', day === data.today && 'text-accent')}
                    >
                      {formatDay(day, { withYear: false })}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right font-medium">Week</th>
                  <th className="px-3 py-2 text-right font-medium">Due done</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.rows.map((row) => (
                  <WeekRow key={row.userId} row={row} />
                ))}
              </tbody>
            </table>
          </Card>
          <p className="text-xs text-ink-muted">
            L = leave, H = holiday. A working day with no time logged shows in red.
          </p>
        </div>
      )}
    </QueryView>
  );
}

function cellText(cell: AttendanceRow['days'][number]): string {
  if (cell.minutes > 0) return formatMinutes(cell.minutes);
  if (cell.kind !== 'work') return CELL_TEXT[cell.kind];
  return cell.missing ? '0' : '–';
}

function WeekRow({ row }: { row: AttendanceRow }) {
  const person = useLookups().people.get(row.userId);
  const short = row.targetMinutes > 0 && row.totalMinutes < row.targetMinutes;
  return (
    <tr>
      <td className="px-3 py-2 font-medium whitespace-nowrap">{person?.name}</td>
      {row.days.map((cell) => (
        <td
          key={cell.day}
          className={cn(
            'px-2 py-2 text-center',
            cell.missing && 'bg-bad/10 font-semibold text-bad',
            cell.kind !== 'work' && 'text-ink-muted',
          )}
        >
          {cellText(cell)}
        </td>
      ))}
      <td className={cn('px-3 py-2 text-right whitespace-nowrap', short ? 'text-warn' : 'text-good')}>
        {formatMinutes(row.totalMinutes)} / {formatMinutes(row.targetMinutes)}
      </td>
      <td className="px-3 py-2 text-right">
        {row.doneThisWeek}/{row.dueThisWeek}
      </td>
    </tr>
  );
}
