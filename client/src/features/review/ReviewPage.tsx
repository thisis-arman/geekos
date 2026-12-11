import { type ReviewItem } from '@geekos/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, EmptyState, QueryView } from '@/components/ui/Feedback';
import { Avatar, PageHeader } from '@/components/ui/Layout';
import { LeaveRow } from '@/features/leave/LeaveCards';
import { SendBackDialog } from '@/features/tasks/SendBackDialog';
import { useTaskAction } from '@/features/tasks/tasksApi';
import { useLookups, useMe } from '@/lib/boot';
import { formatRelative } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useReviewInbox } from './reviewApi';

/** "Needs your call" (REV-01–02): everything waiting for the person's decision. */
export function ReviewPage() {
  const inbox = useReviewInbox();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Needs your call" subtitle="Work waiting for your review, oldest first." />
      <QueryView query={inbox} empty={<EmptyState title="All clear">Nothing is waiting for you.</EmptyState>}>
        {(items) => (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {items.map((item) =>
                item.kind === 'task' ? (
                  <ReviewRow key={item.task.id} item={item} />
                ) : (
                  <LeaveRow key={item.leave.id} leave={item.leave} showPerson overdue={item.overdue} />
                ),
              )}
            </ul>
          </Card>
        )}
      </QueryView>
    </div>
  );
}

type TaskItem = Extract<ReviewItem, { kind: 'task' }>;

function ReviewRow({ item }: { item: TaskItem }) {
  const me = useMe();
  const { people, departments } = useLookups();
  const owner = people.get(item.task.ownerId);
  const action = useTaskAction(item.task.id);
  const [sendingBack, setSendingBack] = useState(false);
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      {owner && <Avatar initials={owner.initials} name={owner.name} />}
      <div className="min-w-0 flex-1">
        <Link to={`/tasks/${item.task.id}`} className="font-medium hover:underline">
          {item.task.title}
        </Link>
        <p className="text-xs text-ink-muted">
          <span className="font-mono">{item.task.code}</span> · {owner?.name} ·{' '}
          {departments.get(item.task.departmentId)?.name} · waiting{' '}
          {formatRelative(item.waitingSince, me.timeZone)}
        </p>
      </div>
      {item.overdue && <Badge tone="bad">Over 24 h</Badge>}
      <Button
        size="sm"
        loading={action.isPending}
        onClick={() => action.mutate({ action: 'approve' }, { onError: toastError })}
      >
        Approve
      </Button>
      <Button size="sm" variant="secondary" onClick={() => setSendingBack(true)}>
        Send back
      </Button>
      {sendingBack && (
        <SendBackDialog taskId={item.task.id} code={item.task.code} onClose={() => setSendingBack(false)} />
      )}
    </li>
  );
}
