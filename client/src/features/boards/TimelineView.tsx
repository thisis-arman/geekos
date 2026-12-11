import { addDays, dayOfWeek, eachDay, type BoardView, type TaskSummary } from '@geekos/shared';
import { Link } from 'react-router';
import { EmptyState } from '@/components/ui/Feedback';
import { StatusBadge } from '@/features/tasks/TaskBadges';
import { useLookups } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { formatDay } from '@/lib/format';
import { useMediaQuery } from './useMediaQuery';

const STATUS_BAR = {
  todo: 'bg-ink-muted/50',
  in_progress: 'bg-accent',
  in_review: 'bg-warn',
  done: 'bg-good',
} as const;

function isLate(task: TaskSummary, today: string): boolean {
  return task.status !== 'done' && task.dueDay != null && task.dueDay < today;
}

/**
 * BOARD-02: 14 days, one row per site, bars from start to due. Under 900 px it becomes a dated
 * agenda list instead (BOARD-08, defect A8).
 */
export function TimelineView({
  board,
  tasks,
  from,
}: {
  board: BoardView;
  tasks: TaskSummary[];
  from: string;
}) {
  const wide = useMediaQuery('(min-width: 900px)');
  const days = eachDay(from, addDays(from, 13));
  const scheduled = tasks.filter((task) => task.dueDay || task.startDay);
  if (scheduled.length === 0)
    return (
      <EmptyState title="Nothing scheduled in these two weeks">
        Give tasks a start or due date to see them here.
      </EmptyState>
    );
  return wide ? (
    <Timeline board={board} tasks={scheduled} days={days} />
  ) : (
    <Agenda board={board} tasks={scheduled} days={days} />
  );
}

function Timeline({ board, tasks, days }: { board: BoardView; tasks: TaskSummary[]; days: string[] }) {
  const { sites } = useLookups();
  const first = days[0] ?? '';
  const last = days.at(-1) ?? '';
  const holidays = new Map(board.holidays.map((holiday) => [holiday.day, holiday.name]));
  const isOff = (day: string) => board.weekendDays.includes(dayOfWeek(day)) || holidays.has(day);
  const visible = tasks.filter(
    (task) => (task.startDay ?? task.dueDay ?? '') <= last && (task.dueDay ?? task.startDay ?? '') >= first,
  );
  const rows = new Map<string, TaskSummary[]>();
  for (const task of visible) rows.set(task.siteId ?? '', [...(rows.get(task.siteId ?? '') ?? []), task]);
  /** The column of a day; days outside the window stick to its edges. */
  const column = (day: string) => {
    if (day < first) return 0;
    if (day > last) return days.length - 1;
    return days.indexOf(day);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      <div className="grid" style={{ gridTemplateColumns: `160px repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="border-b border-line" />
        {days.map((day) => (
          <div
            key={day}
            title={holidays.get(day)}
            className={cn(
              'border-b border-l border-line px-1 py-2 text-center text-[11px]',
              isOff(day) && 'bg-canvas text-ink-muted',
              day === board.today && 'font-bold text-accent',
            )}
          >
            {formatDay(day, { withYear: false }).replace(' ', '\n')}
          </div>
        ))}
        {[...rows.entries()].map(([siteId, rowTasks]) => (
          <div key={siteId || 'none'} className="contents">
            <div
              className="truncate border-b border-line px-3 py-2 text-sm font-semibold"
              style={{ gridRow: `span ${rowTasks.length}` }}
            >
              {siteId ? sites.get(siteId)?.domain : 'No site'}
            </div>
            {rowTasks.map((task) => {
              const start = column(task.startDay ?? task.dueDay ?? first);
              const end = column(task.dueDay ?? task.startDay ?? first);
              return (
                <div
                  key={task.id}
                  className="relative col-span-full col-start-2 grid h-9 border-b border-line"
                  style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
                >
                  {days.map((day) => (
                    <div key={day} className={cn('border-l border-line', isOff(day) && 'bg-canvas')} />
                  ))}
                  {days.includes(board.today) && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-bad/70"
                      style={{ left: `${((days.indexOf(board.today) + 0.5) / days.length) * 100}%` }}
                      aria-hidden
                    />
                  )}
                  <Link
                    to={`/tasks/${task.id}`}
                    title={`${task.code} ${task.title}`}
                    className={cn(
                      'absolute top-1.5 bottom-1.5 truncate rounded-md px-2 text-xs leading-6 font-medium text-white',
                      isLate(task, board.today) ? 'bg-bad' : STATUS_BAR[task.status],
                    )}
                    style={{
                      left: `calc(${(start / days.length) * 100}% + 2px)`,
                      width: `calc(${((end - start + 1) / days.length) * 100}% - 4px)`,
                    }}
                  >
                    {task.code} {task.title}
                  </Link>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function Agenda({ board, tasks, days }: { board: BoardView; tasks: TaskSummary[]; days: string[] }) {
  const byDay = days
    .map((day) => ({ day, tasks: tasks.filter((task) => (task.dueDay ?? task.startDay) === day) }))
    .filter((group) => group.tasks.length > 0);
  const late = tasks.filter((task) => isLate(task, board.today) && (task.dueDay ?? '') < (days[0] ?? ''));
  return (
    <div className="space-y-3">
      {late.length > 0 && <AgendaGroup title="Late" tasks={late} today={board.today} />}
      {byDay.map((group) => (
        <AgendaGroup
          key={group.day}
          title={group.day === board.today ? `Today · ${formatDay(group.day)}` : formatDay(group.day)}
          tasks={group.tasks}
          today={board.today}
        />
      ))}
    </div>
  );
}

function AgendaGroup({ title, tasks, today }: { title: string; tasks: TaskSummary[]; today: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card">
      <h3 className="border-b border-line px-3 py-2 text-sm font-semibold">{title}</h3>
      <ul className="divide-y divide-line">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-center gap-2 px-3 py-2">
            <Link
              to={`/tasks/${task.id}`}
              className={cn('min-w-0 flex-1 truncate text-sm', isLate(task, today) && 'text-bad')}
            >
              <span className="font-mono text-xs text-ink-muted">{task.code}</span> {task.title}
            </Link>
            <StatusBadge status={task.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}
