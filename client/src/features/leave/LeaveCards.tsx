import { LEAVE_KIND_LABELS, type LeaveView } from '@geekos/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Feedback';
import { Stat } from '@/components/ui/Layout';
import { useLookups } from '@/lib/boot';
import { formatDay } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useCancelLeave, useDecideLeave, useLeaveBalance } from './leaveApi';
import { RequestLeaveDialog } from './RequestLeaveDialog';

const STATUS_TONES = { pending: 'warn', approved: 'good', declined: 'bad', cancelled: undefined } as const;

/** DAY-08: the leave balance with a "Request leave" button, used on My Day and the Leave page. */
export function LeaveBalanceStat() {
  const balance = useLeaveBalance();
  const [requesting, setRequesting] = useState(false);
  const left = balance.data?.left;
  return (
    <div className="relative">
      <Stat label="Leave left" value={left === undefined ? '—' : `${left} days`} />
      <button
        type="button"
        className="absolute top-3 right-3 text-xs font-semibold text-accent hover:underline"
        onClick={() => setRequesting(true)}
      >
        Request
      </button>
      {requesting && <RequestLeaveDialog onClose={() => setRequesting(false)} />}
    </div>
  );
}

export function LeaveRow({
  leave,
  showPerson,
  overdue,
}: {
  leave: LeaveView;
  showPerson?: boolean;
  overdue?: boolean;
}) {
  const { people } = useLookups();
  const decide = useDecideLeave();
  const cancel = useCancelLeave();
  const range =
    leave.startDay === leave.endDay
      ? formatDay(leave.startDay)
      : `${formatDay(leave.startDay)} – ${formatDay(leave.endDay)}`;
  return (
    <li className="flex flex-wrap items-center gap-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {showPerson && `${people.get(leave.userId)?.name ?? 'Someone'} · `}
          {range}
        </p>
        <p className="text-xs text-ink-muted">
          {LEAVE_KIND_LABELS[leave.kind]} · {leave.workingDays} working day
          {leave.workingDays === 1 ? '' : 's'}
          {leave.note && ` · ${leave.note}`}
          {leave.decisionNote && ` · Reply: ${leave.decisionNote}`}
        </p>
      </div>
      {overdue && <Badge tone="bad">Over 24 h</Badge>}
      <Badge tone={STATUS_TONES[leave.status]}>{leave.status}</Badge>
      {leave.canDecide && (
        <>
          <Button
            size="sm"
            loading={decide.isPending}
            onClick={() => decide.mutate({ id: leave.id, decision: 'approve' }, { onError: toastError })}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => decide.mutate({ id: leave.id, decision: 'decline' }, { onError: toastError })}
          >
            Decline
          </Button>
        </>
      )}
      {leave.canCancel && (
        <Button size="sm" variant="ghost" onClick={() => cancel.mutate(leave.id, { onError: toastError })}>
          {leave.status === 'pending' ? 'Cancel' : 'Remove'}
        </Button>
      )}
    </li>
  );
}
