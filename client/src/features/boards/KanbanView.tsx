import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { TASK_STATUS_LABELS, TASK_STATUSES, type TaskStatus, type TaskSummary } from '@geekos/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/Layout';
import { PriorityBadge } from '@/features/tasks/TaskBadges';
import { useLookups } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { formatDay } from '@/lib/format';
import { toast } from 'sonner';
import { SendBackDialog } from '@/features/tasks/SendBackDialog';
import { useAnyTaskAction } from '@/features/tasks/tasksApi';
import { toastError } from '@/lib/forms';
import { StatusMenu } from './MoveTaskButton';
import { actionForMove } from './statusMoves';

/**
 * BOARD-04: four columns. Dragging works with mouse, touch (press and hold) and keyboard
 * (defect A7), and every card also has a status menu.
 */
export function KanbanView({ tasks, today }: { tasks: TaskSummary[]; today: string }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const [dragged, setDragged] = useState<TaskSummary | null>(null);
  const action = useAnyTaskAction();
  const [sendingBack, setSendingBack] = useState<TaskSummary | null>(null);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    const task = tasks.find((item) => item.id === active.id);
    if (!task || !over || over.id === task.status) return;
    const to = over.id as TaskStatus;
    const name = actionForMove(task.status, to);
    if (!name)
      toast.error(
        `A task cannot go straight from ${TASK_STATUS_LABELS[task.status]} to ${TASK_STATUS_LABELS[to]}.`,
      );
    else if (name === 'send_back') setSendingBack(task);
    else action.mutate({ id: task.id, action: name }, { onError: toastError });
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragged(tasks.find((task) => task.id === active.id) ?? null)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragged(null)}
    >
      {/* On phones the columns scroll sideways one at a time (defect A8). */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        {TASK_STATUSES.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={tasks.filter((task) => task.status === status)}
            today={today}
          />
        ))}
      </div>
      <DragOverlay>{dragged ? <Card task={dragged} today={today} overlay /> : null}</DragOverlay>
      {sendingBack && (
        <SendBackDialog
          taskId={sendingBack.id}
          code={sendingBack.code}
          onClose={() => setSendingBack(null)}
        />
      )}
    </DndContext>
  );
}

function Column({ status, tasks, today }: { status: TaskStatus; tasks: TaskSummary[]; today: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      className={cn(
        'w-[82vw] shrink-0 snap-start rounded-2xl bg-canvas p-2 md:w-auto',
        isOver && 'ring-2 ring-accent',
      )}
      aria-label={TASK_STATUS_LABELS[status]}
    >
      <h3 className="px-1 pb-2 text-sm font-semibold">
        {TASK_STATUS_LABELS[status]} <span className="text-ink-muted">{tasks.length}</span>
      </h3>
      <div className="min-h-24 space-y-2">
        {tasks.map((task) => (
          <DraggableCard key={task.id} task={task} today={today} />
        ))}
      </div>
    </section>
  );
}

function DraggableCard({ task, today }: { task: TaskSummary; today: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn('touch-manipulation', isDragging && 'opacity-30')}
    >
      <Card task={task} today={today} />
    </div>
  );
}

function Card({ task, today, overlay }: { task: TaskSummary; today: string; overlay?: boolean }) {
  const { people } = useLookups();
  const owner = people.get(task.ownerId);
  const late = task.status !== 'done' && task.dueDay != null && task.dueDay < today;
  return (
    <article
      className={cn('rounded-xl border border-line bg-card p-3 shadow-sm', overlay && 'rotate-2 shadow-xl')}
    >
      <div className="flex items-start gap-2">
        <Link
          to={`/tasks/${task.id}`}
          className="min-w-0 flex-1 text-sm font-medium hover:underline"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {task.title}
        </Link>
        <div onPointerDown={(event) => event.stopPropagation()}>{!overlay && <StatusMenu task={task} />}</div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <span className="font-mono">{task.code}</span>
        <PriorityBadge priority={task.priority} />
        {task.dueDay && <span className={late ? 'text-bad' : undefined}>{formatDay(task.dueDay)}</span>}
        {task.subtaskCount > 0 && (
          <span>
            {task.subtasksDone}/{task.subtaskCount}
          </span>
        )}
        {owner && (
          <span className="ml-auto">
            <Avatar initials={owner.initials} name={owner.name} size="sm" />
          </span>
        )}
      </div>
    </article>
  );
}
