import { type TaskSummary } from '@geekos/shared';
import { CalendarClock, GripVertical, Play, Square } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { PriorityBadge, StatusBadge } from '@/features/tasks/TaskBadges';
import { useMoveToTomorrow, useTaskAction } from '@/features/tasks/tasksApi';
import { useStartTimer, useStopTimer, useTimer } from '@/features/time/timeApi';
import { cn } from '@/lib/cn';
import { formatDay, formatMinutes } from '@/lib/format';
import { toastError } from '@/lib/forms';

interface DayTaskRowProps {
  task: TaskSummary;
  minutes: number;
  /** Drag handle props from dnd-kit when the list can be reordered (DAY-09). */
  handle?: React.HTMLAttributes<HTMLButtonElement>;
}

/** One task in My Day: tick to finish, timer, move to tomorrow. */
export function DayTaskRow({ task, minutes, handle }: DayTaskRowProps) {
  const timer = useTimer().data;
  const start = useStartTimer();
  const stop = useStopTimer();
  const action = useTaskAction(task.id);
  const tomorrow = useMoveToTomorrow(task.id);
  const running = timer?.taskId === task.id;
  const isDone = task.status === 'done';
  const canTick = task.status === 'todo' || task.status === 'in_progress';

  return (
    <div className={cn('flex items-center gap-2 px-3 py-2.5', running && 'bg-accent-soft/60')}>
      {handle && (
        <button
          type="button"
          className="cursor-grab touch-none text-ink-muted"
          aria-label={`Move ${task.code}`}
          {...handle}
        >
          <GripVertical className="size-4" />
        </button>
      )}
      <input
        type="checkbox"
        className="size-4.5 shrink-0 accent-accent"
        aria-label={`Mark ${task.code} done`}
        checked={isDone || task.status === 'in_review'}
        disabled={!canTick || action.isPending}
        onChange={() => action.mutate({ action: 'complete' }, { onError: toastError })}
      />
      <Link to={`/tasks/${task.id}`} className="min-w-0 flex-1">
        <span className={cn('block truncate font-medium', isDone && 'text-ink-muted line-through')}>
          {task.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
          <span className="font-mono">{task.code}</span>
          {task.dueDay && (
            <span className={task.moved ? 'text-warn' : undefined}>due {formatDay(task.dueDay)}</span>
          )}
          {task.subtaskCount > 0 && (
            <span>
              {task.subtasksDone}/{task.subtaskCount} subtasks
            </span>
          )}
          {task.estimateMinutes ? <span>est. {formatMinutes(task.estimateMinutes)}</span> : null}
        </span>
      </Link>
      <PriorityBadge priority={task.priority} />
      {task.status !== 'todo' && !isDone && (
        <span className="hidden sm:inline">
          <StatusBadge status={task.status} />
        </span>
      )}
      {minutes > 0 && <span className="text-sm tabular-nums text-ink-soft">{formatMinutes(minutes)}</span>}
      {!isDone && task.status !== 'in_review' && (
        <>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Move ${task.code} to tomorrow`}
            title="Move to tomorrow"
            loading={tomorrow.isPending}
            onClick={() => tomorrow.mutate(undefined, { onError: toastError })}
          >
            <CalendarClock className="size-4" />
          </Button>
          {running ? (
            <Button
              variant="danger"
              size="icon"
              aria-label="Stop timer"
              onClick={() => stop.mutate('manual', { onError: toastError })}
            >
              <Square className="size-4" />
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="icon"
              aria-label={`Start timer on ${task.code}`}
              loading={start.isPending}
              onClick={() => start.mutate({ taskId: task.id }, { onError: toastError })}
            >
              <Play className="size-4" />
            </Button>
          )}
        </>
      )}
    </div>
  );
}
