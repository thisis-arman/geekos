import {
  addDays,
  SITE_HEALTH,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type SiteHealth,
  type TaskSummary,
} from '@geekos/shared';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Badge, EmptyState, QueryView } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { PageHeader, Stat, Tabs } from '@/components/ui/Layout';
import { HEALTH_LABELS, HEALTH_TONES } from '@/features/settings/SitesSettings';
import { useSetSiteHealth } from '@/features/settings/orgApi';
import { TaskFormDialog } from '@/features/tasks/TaskFormDialog';
import { useBoot, useIsManager, useLookups, useMe } from '@/lib/boot';
import { formatDay, formatMinutes } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useBoardCounts, useBoard } from './boardsApi';
import { KanbanView } from './KanbanView';
import { ListView } from './ListView';
import { TimelineView } from './TimelineView';

type View = 'timeline' | 'list' | 'kanban';
interface Filters {
  ownerId: string;
  siteId: string;
  priority: string;
  dueFrom: string;
  dueTo: string;
}
const NO_FILTERS: Filters = { ownerId: '', siteId: '', priority: '', dueFrom: '', dueTo: '' };

/** BOARD-06: filters and view are remembered per person (in this browser). */
function useSavedState<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? ({ ...initial, ...JSON.parse(saved) } as T) : initial;
    } catch {
      return initial;
    }
  });
  return [
    value,
    (next: T) => {
      setValue(next);
      localStorage.setItem(key, JSON.stringify(next));
    },
  ];
}

/** /boards → the person's own department (or the first one). */
export function BoardsIndex() {
  const boot = useBoot();
  const me = useMe();
  const target = me.departmentId ?? boot.departments.find((department) => !department.archived)?.id;
  if (!target)
    return <EmptyState title="No departments yet">An Admin adds departments in Settings.</EmptyState>;
  return <Navigate to={`/boards/${target}`} replace />;
}

/** Department board (BOARD-01–08). */
export function BoardPage() {
  const { departmentId = '' } = useParams();
  const me = useMe();
  const navigate = useNavigate();
  const boot = useBoot();
  const counts = useBoardCounts();
  const [view, setView] = useSavedState<{ view: View }>(`geekos:${me.id}:board-view`, { view: 'kanban' });
  const [filters, setFilters] = useSavedState<Filters>(
    `geekos:${me.id}:board-filters:${departmentId}`,
    NO_FILTERS,
  );
  const [from, setFrom] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const board = useBoard(departmentId, from);
  const department = boot.departments.find((item) => item.id === departmentId);
  const openCount = (id: string) => counts.data?.find((count) => count.departmentId === id)?.open ?? 0;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <PageHeader
        title={department ? `${department.name} board` : 'Board'}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New task
          </Button>
        }
      />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Departments">
        {boot.departments
          .filter((item) => !item.archived)
          .map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={item.id === departmentId ? 'primary' : 'secondary'}
              onClick={() => void navigate(`/boards/${item.id}`)}
            >
              <span className="size-2 rounded-full" style={{ background: item.color }} aria-hidden />
              {item.name} <span className="opacity-70">{openCount(item.id)}</span>
            </Button>
          ))}
      </div>
      <QueryView query={board} rows={6}>
        {(data) => {
          const windowStart = from ?? addDays(data.today, -3);
          return (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Stat label="Open" value={String(data.summary.open)} />
                <Stat
                  label="Waiting for review"
                  value={String(data.summary.waiting)}
                  tone={data.summary.waiting ? 'warn' : undefined}
                />
                <Stat
                  label="Overdue"
                  value={String(data.summary.overdue)}
                  tone={data.summary.overdue ? 'bad' : undefined}
                />
                <Stat label="Done, 30 days" value={String(data.summary.doneLast30Days)} />
                <Stat label="Logged, 30 days" value={formatMinutes(data.summary.minutesLast30Days)} />
                <Stat label="Open work estimated" value={formatMinutes(data.summary.openEstimateMinutes)} />
              </div>
              <SiteHealthStrip departmentId={departmentId} />
              <div className="flex flex-wrap items-center gap-2">
                <Tabs
                  label="Board view"
                  value={view.view}
                  onChange={(value) => setView({ view: value })}
                  tabs={[
                    { value: 'timeline', label: 'Timeline' },
                    { value: 'list', label: 'List' },
                    { value: 'kanban', label: 'Kanban' },
                  ]}
                />
                {view.view === 'timeline' && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label="Previous week"
                      onClick={() => setFrom(addDays(windowStart, -7))}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <span className="text-sm text-ink-muted">
                      {formatDay(windowStart)} – {formatDay(addDays(windowStart, 13))}
                    </span>
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label="Next week"
                      onClick={() => setFrom(addDays(windowStart, 7))}
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                )}
              </div>
              <FilterBar departmentId={departmentId} filters={filters} onChange={setFilters} />
              <BoardBody
                view={view.view}
                tasks={applyFilters(data.tasks, filters)}
                board={data}
                from={windowStart}
              />
            </>
          );
        }}
      </QueryView>
      {creating && <TaskFormDialog defaults={{ departmentId }} onClose={() => setCreating(false)} />}
    </div>
  );
}

function applyFilters(tasks: TaskSummary[], filters: Filters): TaskSummary[] {
  return tasks.filter(
    (task) =>
      (!filters.ownerId || task.ownerId === filters.ownerId) &&
      (!filters.siteId || task.siteId === filters.siteId) &&
      (!filters.priority || task.priority === filters.priority) &&
      (!filters.dueFrom || (task.dueDay ?? '') >= filters.dueFrom) &&
      (!filters.dueTo || (task.dueDay != null && task.dueDay <= filters.dueTo)),
  );
}

function BoardBody({
  view,
  tasks,
  board,
  from,
}: {
  view: View;
  tasks: TaskSummary[];
  board: Parameters<typeof TimelineView>[0]['board'];
  from: string;
}) {
  if (view === 'timeline') return <TimelineView board={board} tasks={tasks} from={from} />;
  if (tasks.length === 0)
    return <EmptyState title="No tasks match">Change the filters or add a task.</EmptyState>;
  return view === 'list' ? (
    <ListView tasks={tasks} today={board.today} />
  ) : (
    <KanbanView tasks={tasks} today={board.today} />
  );
}

function FilterBar({
  departmentId,
  filters,
  onChange,
}: {
  departmentId: string;
  filters: Filters;
  onChange: (filters: Filters) => void;
}) {
  const boot = useBoot();
  const people = useMemo(() => boot.people.filter((person) => person.status === 'active'), [boot.people]);
  const set = (key: keyof Filters) => (event: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    onChange({ ...filters, [key]: event.target.value });
  const active = Object.values(filters).some(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label="Owner" className="w-auto" value={filters.ownerId} onChange={set('ownerId')}>
        <option value="">Everyone</option>
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
      </Select>
      <Select aria-label="Site" className="w-auto" value={filters.siteId} onChange={set('siteId')}>
        <option value="">All sites</option>
        {boot.sites
          .filter((site) => site.departmentId === departmentId)
          .map((site) => (
            <option key={site.id} value={site.id}>
              {site.domain}
            </option>
          ))}
      </Select>
      <Select aria-label="Priority" className="w-auto" value={filters.priority} onChange={set('priority')}>
        <option value="">Any priority</option>
        {TASK_PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {TASK_PRIORITY_LABELS[priority]}
          </option>
        ))}
      </Select>
      <Input
        aria-label="Due from"
        type="date"
        className="w-auto"
        value={filters.dueFrom}
        onChange={set('dueFrom')}
      />
      <Input
        aria-label="Due to"
        type="date"
        className="w-auto"
        value={filters.dueTo}
        onChange={set('dueTo')}
      />
      {active && (
        <Button variant="ghost" size="sm" onClick={() => onChange(NO_FILTERS)}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

/** BOARD-07: Leads (and Owner/Admin) set each site's health right from the board. */
function SiteHealthStrip({ departmentId }: { departmentId: string }) {
  const boot = useBoot();
  const me = useMe();
  const isManager = useIsManager();
  const { departments } = useLookups();
  const setHealth = useSetSiteHealth();
  const sites = boot.sites.filter((site) => site.departmentId === departmentId && site.active);
  const canEdit = isManager || (me.role === 'lead' && departments.get(departmentId)?.id === me.departmentId);
  if (sites.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {sites.map((site) => (
        <div
          key={site.id}
          className="flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-1.5 text-sm"
        >
          <span className="font-medium">{site.domain}</span>
          {canEdit ? (
            <Select
              aria-label={`Health of ${site.domain}`}
              className="h-8 w-auto py-0 text-xs"
              value={site.health}
              onChange={(event) =>
                setHealth.mutate(
                  { id: site.id, health: event.target.value as SiteHealth },
                  { onError: toastError },
                )
              }
            >
              {SITE_HEALTH.map((health) => (
                <option key={health} value={health}>
                  {HEALTH_LABELS[health]}
                </option>
              ))}
            </Select>
          ) : (
            <Badge tone={HEALTH_TONES[site.health]}>{HEALTH_LABELS[site.health]}</Badge>
          )}
        </div>
      ))}
    </div>
  );
}
