import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  addDays,
  DAY_TAB_LABELS,
  DAY_TABS,
  type DayTab,
  type DayView,
  type TaskSummary,
} from '@geekos/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryView } from '@/components/ui/Feedback';
import { PageHeader, Stat, Tabs } from '@/components/ui/Layout';
import { ForgottenTimerCard } from '@/features/time/MyTimePage';
import { useLookups, useMe } from '@/lib/boot';
import { formatDay, formatMinutes } from '@/lib/format';
import { useDay, useSaveDayOrder } from './dayApi';
import { DayTaskRow } from './DayTaskRow';
import { LeaveBalanceStat } from '@/features/leave/LeaveCards';
import { CsLogCard } from './CsLogCard';
import { MyTargets } from './MyTargets';
import { QuickAddBar } from './QuickAddBar';

/** My Day (DAY-01–05, DAY-09): the start page for everyone. */
export function MyDayPage() {
  const me = useMe();
  const [day, setDay] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<DayTab>('today');
  const view = useDay(day);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title={`Good ${greeting()}, ${me.name.split(' ')[0]}`}
        subtitle={view.data ? dayLabel(view.data) : ' '}
      />
      <ForgottenTimerCard />
      <QueryView query={view} rows={6}>
        {(data) => (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Previous day"
                onClick={() => setDay(addDays(data.day, -1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant={data.day === data.today ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setDay(undefined)}
              >
                Today
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Next day"
                onClick={() => setDay(addDays(data.day, 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Stat label="Done today" value={String(data.stats.doneToday)} />
              <Stat
                label="Overdue"
                value={String(data.stats.overdue)}
                tone={data.stats.overdue > 0 ? 'bad' : undefined}
              />
              <Stat label="Logged" value={formatMinutes(data.stats.minutesLogged)} />
              <Stat
                label="Check-in streak"
                value={data.stats.checkinStreak === null ? '—' : `${data.stats.checkinStreak} days`}
              />
              <LeaveBalanceStat />
            </div>
            <MyTargets day={data.day} />
            <CsLogCard day={data.day} />
            <QuickAddBar day={data.day} />
            <Tabs
              label="My Day lists"
              value={tab}
              onChange={setTab}
              tabs={DAY_TABS.map((value) => ({
                value,
                label: DAY_TAB_LABELS[value],
                count: data.tabs[value].length,
              }))}
            />
            <TabContent view={data} tab={tab} />
          </>
        )}
      </QueryView>
    </div>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  return hour < 17 ? 'afternoon' : 'evening';
}

function dayLabel(view: DayView): string {
  return view.day === view.today ? `Today, ${formatDay(view.day)}` : formatDay(view.day, { withYear: true });
}

const EMPTY_TEXT: Record<DayTab, string> = {
  today: 'Nothing planned for this day. Add a task above or pull one in from This week.',
  week: 'Nothing due in the coming week.',
  overdue: 'Nothing overdue. Nice.',
  review: 'None of your work is waiting for review.',
  later: 'No later work.',
  done: 'Nothing finished on this day yet.',
};

/** DAY-04: grouped by site, with the time logged per group. */
function TabContent({ view, tab }: { view: DayView; tab: DayTab }) {
  const { sites } = useLookups();
  const tasks = view.tabs[tab];
  const ordered = useMemo(
    () => (tab === 'today' ? applyOrder(tasks, view.order) : tasks),
    [tab, tasks, view.order],
  );
  const groups = useMemo(() => {
    const map = new Map<string, TaskSummary[]>();
    for (const task of ordered) map.set(task.siteId ?? '', [...(map.get(task.siteId ?? '') ?? []), task]);
    // Tasks without a site go last.
    return [...map.entries()].sort(([a], [b]) => Number(a === '') - Number(b === ''));
  }, [ordered]);

  if (tasks.length === 0) return <EmptyState title={DAY_TAB_LABELS[tab]}>{EMPTY_TEXT[tab]}</EmptyState>;
  return (
    <div className="space-y-4">
      {groups.map(([siteId, group]) => {
        const minutes = group.reduce((sum, task) => sum + (view.minutesByTask[task.id] ?? 0), 0);
        return (
          <Card key={siteId || 'none'} className="p-0">
            <div className="flex items-center justify-between border-b border-line px-3 py-2 text-sm">
              <span className="font-semibold">{siteId ? sites.get(siteId)?.domain : 'No site'}</span>
              {minutes > 0 && <span className="text-ink-muted">{formatMinutes(minutes)} logged</span>}
            </div>
            {tab === 'today' ? (
              <SortableGroup view={view} group={group} ordered={ordered} />
            ) : (
              <div className="divide-y divide-line">
                {group.map((task) => (
                  <DayTaskRow key={task.id} task={task} minutes={view.minutesByTask[task.id] ?? 0} />
                ))}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function applyOrder(tasks: TaskSummary[], order: string[]): TaskSummary[] {
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...tasks].sort(
    (a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER),
  );
}

/** DAY-09: drag (mouse, touch or keyboard) to set your own order. */
function SortableGroup({
  view,
  group,
  ordered,
}: {
  view: DayView;
  group: TaskSummary[];
  ordered: TaskSummary[];
}) {
  const save = useSaveDayOrder();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = ordered.map((task) => task.id);
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    save.mutate({ day: view.day, taskIds: next });
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={group.map((task) => task.id)} strategy={verticalListSortingStrategy}>
        <div className="divide-y divide-line">
          {group.map((task) => (
            <SortableRow key={task.id} task={task} minutes={view.minutesByTask[task.id] ?? 0} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function SortableRow({ task, minutes }: { task: TaskSummary; minutes: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'relative z-10 bg-card shadow-lg' : undefined}
    >
      <DayTaskRow task={task} minutes={minutes} handle={{ ...attributes, ...listeners }} />
    </div>
  );
}
