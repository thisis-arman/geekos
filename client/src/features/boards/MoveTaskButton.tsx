import { TASK_STATUS_LABELS, TASK_STATUSES, type TaskStatus, type TaskSummary } from '@geekos/shared';
import { MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { SendBackDialog } from '@/features/tasks/SendBackDialog';
import { useTaskAction } from '@/features/tasks/tasksApi';
import { toastError } from '@/lib/forms';
import { actionForMove } from './statusMoves';

/** The status menu on every card and row: the touch-free fallback for dragging (defect A7). */
export function StatusMenu({ task }: { task: TaskSummary }) {
  const action = useTaskAction(task.id);
  const [sendingBack, setSendingBack] = useState(false);
  const move = (to: TaskStatus) => {
    const name = actionForMove(task.status, to);
    if (!name)
      toast.error(
        `A task cannot go straight from ${TASK_STATUS_LABELS[task.status]} to ${TASK_STATUS_LABELS[to]}.`,
      );
    else if (name === 'send_back') setSendingBack(true);
    else action.mutate({ action: name }, { onError: toastError });
  };
  const dialog = sendingBack ? (
    <SendBackDialog taskId={task.id} code={task.code} onClose={() => setSendingBack(false)} />
  ) : null;
  return (
    <>
      <Menu
        trigger={
          <Button variant="ghost" size="icon" aria-label={`Change status of ${task.code}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        }
        items={TASK_STATUSES.filter((status) => status !== task.status).map((status) => ({
          label: `Move to ${TASK_STATUS_LABELS[status]}`,
          onSelect: () => move(status),
        }))}
      />
      {dialog}
    </>
  );
}
