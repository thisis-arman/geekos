import { addDays, dayOfWeek, eachDay, toLocalDay } from '@geekos/shared';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryView } from '@/components/ui/Feedback';
import { PageHeader, Stat } from '@/components/ui/Layout';
import { useHolidays } from '@/features/settings/orgApi';
import { useBoot, useIsManager, useLookups, useMe } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { useLeaveBalance, useLeaveList } from './leaveApi';
import { LeaveRow } from './LeaveCards';
import { RequestLeaveDialog } from './RequestLeaveDialog';

/** Leave: balance, requests, decisions and the month calendar (LEAVE-01–05). */
export function LeavePage() {
  const me = useMe();
  const isManager = useIsManager();
  const balance = useLeaveBalance();
  const mine = useLeaveList({ userId: me.id });
  const pending = useLeaveList({ status: 'pending' });
  const [requesting, setRequesting] = useState(false);
  const waiting = (pending.data ?? []).filter((leave) => leave.canDecide);
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Leave"
        actions={
          <Button onClick={() => setRequesting(true)}>
            <Plus className="size-4" /> {isManager ? 'Request or book leave' : 'Request leave'}
          </Button>
        }
      />
      <QueryView query={balance}>
        {(data) => (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={`Annual days ${data.year}`} value={String(data.allowance)} />
            <Stat label="Carried over" value={String(data.carriedOver)} />
            <Stat label="Used or waiting" value={`${data.used} + ${data.pending}`} />
            <Stat label="Left" value={String(data.left)} tone={data.left < 0 ? 'bad' : 'good'} />
          </div>
        )}
      </QueryView>
      {waiting.length > 0 && (
        <Card className="p-0">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Waiting for your decision</h2>
          <ul className="divide-y divide-line">
            {waiting.map((leave) => (
              <LeaveRow key={leave.id} leave={leave} showPerson />
            ))}
          </ul>
        </Card>
      )}
      <MonthCalendar />
      <Card className="p-0">
        <h2 className="border-b border-line px-4 py-3 font-semibold">My requests</h2>
        <QueryView
          query={mine}
          empty={<EmptyState title="No leave yet">Requests you send show here.</EmptyState>}
        >
          {(list) => (
            <ul className="divide-y divide-line">
              {list.map((leave) => (
                <LeaveRow key={leave.id} leave={leave} />
              ))}
            </ul>
          )}
        </QueryView>
      </Card>
      {requesting && <RequestLeaveDialog onClose={() => setRequesting(false)} />}
    </div>
  );
}

/** LEAVE-05: who is away each day this month, and the holidays. */
function MonthCalendar() {
  const me = useMe();
  const boot = useBoot();
  const { people } = useLookups();
  const [month, setMonth] = useState(() => toLocalDay(new Date(), me.timeZone).slice(0, 7));
  const first = `${month}-01`;
  const next = addDays(first, 40).slice(0, 7);
  const last = addDays(`${next}-01`, -1);
  const leave = useLeaveList({ from: first, to: last });
  const holidays = useHolidays({ from: first, to: last });
  const lead = (dayOfWeek(first) - (Math.max(...boot.settings.weekendDays, 0) + 1) + 14) % 7;
  const days = eachDay(first, last);
  const shift = (amount: number) => setMonth(addDays(`${month}-15`, amount * 30).slice(0, 7));
  const title = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${first}T00:00:00Z`),
  );
  return (
    <Card>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="font-semibold">{title}</h2>
        <Button
          variant="secondary"
          size="icon"
          className="ml-auto"
          aria-label="Previous month"
          onClick={() => shift(-1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button variant="secondary" size="icon" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight className="size-4" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-xs">
        {Array.from({ length: lead }, (_, index) => (
          <div key={`pad-${index}`} />
        ))}
        {days.map((day) => {
          const away = (leave.data ?? []).filter(
            (item) =>
              item.status !== 'cancelled' &&
              item.status !== 'declined' &&
              item.startDay <= day &&
              item.endDay >= day,
          );
          const holiday = holidays.data?.find((item) => item.day === day);
          const off = boot.settings.weekendDays.includes(dayOfWeek(day));
          return (
            <div
              key={day}
              className={cn('min-h-20 rounded-lg border border-line p-1.5', (off || holiday) && 'bg-canvas')}
            >
              <p className="font-semibold">{Number(day.slice(8))}</p>
              {holiday && <p className="truncate text-warn">{holiday.name}</p>}
              {away.map((item) => (
                <p
                  key={item.id}
                  className={cn(
                    'truncate rounded px-1',
                    item.status === 'pending' ? 'bg-warn/15' : 'bg-accent/10',
                  )}
                >
                  {people.get(item.userId)?.name.split(' ')[0]}
                </p>
              ))}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-ink-muted">
        Shaded days are weekends or holidays. Yellow names are waiting for a decision.
      </p>
    </Card>
  );
}
