import { TASK_STATUS_LABELS, TASK_STATUSES, type TaskSummary } from '@geekos/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Layout';
import { SendBackDialog } from '@/features/tasks/SendBackDialog';
import { PriorityBadge } from '@/features/tasks/TaskBadges';
import { useTaskAction } from '@/features/tasks/tasksApi';
import { useLookups } from '@/lib/boot';
import { formatDay } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { StatusMenu } from './MoveTaskButton';

/** BOARD-03: grouped by status, with approve and send back inline. */
export function ListView({ tasks, today }: { tasks: TaskSummary[]; today: string }) {
  return (
    <div className="space-y-4">
      {TASK_STATUSES.map((status) => {
        const group = tasks.filter((task) => task.status === status);
        if (group.length === 0) return null;
        return (
          <section key={status} className="rounded-2xl border border-line bg-card">
            <h3 className="border-b border-line px-3 py-2 text-sm font-semibold">
              {TASK_STATUS_LABELS[status]} <span className="text-ink-muted">{group.length}</span>
            </h3>
            <ul className="divide-y divide-line">
              {group.map((task) => (
                <ListRow key={task.id} task={task} today={today} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function ListRow({ task, today }: { task: TaskSummary; today: string }) {
  const { people } = useLookups();
  const owner = people.get(task.ownerId);
  const action = useTaskAction(task.id);
  const [sendingBack, setSendingBack] = useState(false);
  const late = task.status !== 'done' && task.dueDay != null && task.dueDay < today;
  return (
    <li className="flex items-center gap-2 px-3 py-2">
      {owner && <Avatar initials={owner.initials} name={owner.name} size="sm" />}
      <Link to={`/tasks/${task.id}`} className="min-w-0 flex-1 truncate text-sm">
        <span className="font-mono text-xs text-ink-muted">{task.code}</span> {task.title}
      </Link>
      <PriorityBadge priority={task.priority} />
      {task.dueDay && (
        <span className={late ? 'text-sm text-bad' : 'text-sm text-ink-muted'}>{formatDay(task.dueDay)}</span>
      )}
      {task.status === 'in_review' && (
        <>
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
        </>
      )}
      <StatusMenu task={task} />
      {sendingBack && (
        <SendBackDialog taskId={task.id} code={task.code} onClose={() => setSendingBack(false)} />
      )}
    </li>
  );
}
