import { TASK_STATUS_LABELS, TASK_STATUSES, type TaskSummary } from '@geekos/shared';
import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryView } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Field';
import { Avatar, PageHeader } from '@/components/ui/Layout';
import { useLookups, useMe } from '@/lib/boot';
import { formatDay } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { PriorityBadge, StatusBadge } from './TaskBadges';
import { TaskFormDialog } from './TaskFormDialog';
import { useBulkTasks, useTaskList } from './tasksApi';

/** Every task the person may see, with filters and bulk edit (TASK-14). */
export function TasksPage() {
  const me = useMe();
  const { departments, people } = useLookups();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('todo,in_progress,in_review');
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const filters = {
    scope,
    departmentId: departmentId || undefined,
    status: status || undefined,
    search: search.trim() || undefined,
    archived,
  };
  const tasks = useTaskList(filters);

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Tasks"
        subtitle="Find any task you work on."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New task
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            aria-label="Search tasks"
            placeholder="Title or code, e.g. VG-12"
            className="pl-9"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Select
          aria-label="Whose tasks"
          className="w-auto"
          value={scope}
          onChange={(event) => setScope(event.target.value as typeof scope)}
        >
          <option value="mine">Mine</option>
          <option value="all">Everything I can see</option>
        </Select>
        <Select
          aria-label="Department"
          className="w-auto"
          value={departmentId}
          onChange={(event) => setDepartmentId(event.target.value)}
        >
          <option value="">All departments</option>
          {[...departments.values()].map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Status"
          className="w-auto"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="todo,in_progress,in_review">Open</option>
          {TASK_STATUSES.map((value) => (
            <option key={value} value={value}>
              {TASK_STATUS_LABELS[value]}
            </option>
          ))}
          <option value="">Any status</option>
        </Select>
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input
            type="checkbox"
            className="accent-accent"
            checked={archived}
            onChange={(event) => setArchived(event.target.checked)}
          />{' '}
          Archived
        </label>
      </div>
      {selected.size > 0 && <BulkBar ids={[...selected]} onDone={() => setSelected(new Set())} />}
      <QueryView query={tasks} rows={6}>
        {(page) =>
          page.items.length === 0 ? (
            <EmptyState
              title="No tasks here"
              action={
                <Button variant="secondary" onClick={() => setCreating(true)}>
                  New task
                </Button>
              }
            >
              Try other filters, or create one.
            </EmptyState>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-line">
                {page.items.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    selected={selected.has(task.id)}
                    onToggle={() => toggle(task.id)}
                    ownerName={people.get(task.ownerId)?.name}
                  />
                ))}
              </ul>
            </Card>
          )
        }
      </QueryView>
      {creating && <TaskFormDialog defaults={{ ownerId: me.id }} onClose={() => setCreating(false)} />}
    </div>
  );
}

function TaskRow({
  task,
  selected,
  onToggle,
  ownerName,
}: {
  task: TaskSummary;
  selected: boolean;
  onToggle: () => void;
  ownerName?: string;
}) {
  const { departments, people } = useLookups();
  const owner = people.get(task.ownerId);
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <input
        type="checkbox"
        className="size-4 accent-accent"
        aria-label={`Select ${task.code}`}
        checked={selected}
        onChange={onToggle}
      />
      <span
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: departments.get(task.departmentId)?.color }}
        aria-hidden
      />
      <Link to={`/tasks/${task.id}`} className="min-w-0 flex-1 hover:underline">
        <span className="mr-2 font-mono text-xs text-ink-muted">{task.code}</span>
        <span className="font-medium">{task.title}</span>
        {task.subtaskCount > 0 && (
          <span className="ml-2 text-xs text-ink-muted">
            {task.subtasksDone}/{task.subtaskCount}
          </span>
        )}
      </Link>
      <PriorityBadge priority={task.priority} />
      {task.dueDay && (
        <span className={task.moved ? 'text-sm text-warn' : 'text-sm text-ink-muted'}>
          {formatDay(task.dueDay)}
        </span>
      )}
      <StatusBadge status={task.status} />
      {owner && <Avatar initials={owner.initials} name={ownerName ?? owner.name} size="sm" />}
    </li>
  );
}

function BulkBar({ ids, onDone }: { ids: string[]; onDone: () => void }) {
  const bulk = useBulkTasks();
  const { people } = useLookups();
  const [ownerId, setOwnerId] = useState('');
  const [dueDay, setDueDay] = useState('');
  const active = useMemo(() => [...people.values()].filter((person) => person.status === 'active'), [people]);
  const apply = () => {
    const set = { ...(ownerId ? { ownerId } : {}), ...(dueDay ? { dueDay } : {}) };
    bulk.mutate(
      { taskIds: ids, set },
      {
        onSuccess: (result) => {
          if (result.failed.length)
            toast.warning(
              `${result.updated.length} changed, ${result.failed.length} could not be: ${result.failed[0]?.message}`,
            );
          else toast.success(`${result.updated.length} tasks changed.`);
          onDone();
        },
        onError: toastError,
      },
    );
  };
  return (
    <Card className="mb-3 flex flex-wrap items-center gap-2 py-3">
      <span className="text-sm font-semibold">{ids.length} selected</span>
      <Select
        aria-label="New owner"
        className="w-auto"
        value={ownerId}
        onChange={(event) => setOwnerId(event.target.value)}
      >
        <option value="">Keep owner</option>
        {active.map((person) => (
          <option key={person.id} value={person.id}>
            {person.name}
          </option>
        ))}
      </Select>
      <Input
        aria-label="New due date"
        type="date"
        className="w-auto"
        value={dueDay}
        onChange={(event) => setDueDay(event.target.value)}
      />
      <Button size="sm" disabled={!ownerId && !dueDay} loading={bulk.isPending} onClick={apply}>
        Apply
      </Button>
      <Button size="sm" variant="ghost" onClick={onDone}>
        Clear
      </Button>
    </Card>
  );
}
