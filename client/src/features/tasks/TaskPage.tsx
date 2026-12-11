import { TASK_ACTION_LABELS, type TaskAction, type TaskView } from '@geekos/shared';
import { ArrowLeft, CalendarClock, ExternalLink, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Badge, QueryView } from '@/components/ui/Feedback';
import { Field, Input } from '@/components/ui/Field';
import { Avatar } from '@/components/ui/Layout';
import { Menu } from '@/components/ui/Menu';
import { useLookups, useMe } from '@/lib/boot';
import { formatDateTime, formatDay, formatMinutes } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { TaskTimeControls } from '@/features/time/TaskTimeControls';
import { PriorityBadge, StatusBadge } from './TaskBadges';
import { Comments } from './Comments';
import { SendBackDialog } from './SendBackDialog';
import { TaskFormDialog } from './TaskFormDialog';
import {
  useAddSubtask,
  useArchiveTask,
  useDeleteTask,
  useMoveToTomorrow,
  useRemoveSubtask,
  useTask,
  useTaskAction,
  useTaskHistory,
  useUpdateSubtask,
} from './tasksApi';

/** A task with its subtasks, links, actions and history (TASK-01–15). */
export function TaskPage() {
  const { id = '' } = useParams();
  const task = useTask(id);
  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/tasks" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Tasks
      </Link>
      <QueryView query={task} rows={6}>
        {(data) => <TaskDetails task={data} />}
      </QueryView>
    </div>
  );
}

function TaskDetails({ task }: { task: TaskView }) {
  const { departments, sites, people } = useLookups();
  const department = departments.get(task.departmentId);
  const [editing, setEditing] = useState(false);
  const person = (id: string | null) => (id ? people.get(id) : undefined);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
      <div className="min-w-0 space-y-5">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-mono text-ink-muted">{task.code}</span>
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {task.archived && <Badge tone="warn">Archived</Badge>}
          </div>
          <h1 className="text-2xl font-bold break-words">{task.title}</h1>
        </div>
        <ActionBar task={task} onEdit={() => setEditing(true)} />
        <TaskTimeControls task={task} />
        {task.blockedBy && (
          <Card className="border-warn/40 bg-warn/5 text-sm">
            Waiting on{' '}
            <Link className="font-semibold underline" to={`/tasks/${task.blockedBy.id}`}>
              {task.blockedBy.code} {task.blockedBy.title}
            </Link>
            {task.blockedBy.status === 'done' && ' (done)'}
          </Card>
        )}
        {task.description && (
          <Card>
            <p className="text-sm whitespace-pre-wrap">{task.description}</p>
          </Card>
        )}
        <Subtasks task={task} />
        {task.links.length > 0 && (
          <Card>
            <h2 className="mb-2 font-semibold">Links</h2>
            <ul className="space-y-1">
              {task.links.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 text-sm text-accent hover:underline"
                  >
                    {link.title} <ExternalLink className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Comments taskId={task.id} />
        <History task={task} />
      </div>

      <Card className="h-fit space-y-3 text-sm">
        <Detail label="Department">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: department?.color }} aria-hidden />
            {department?.name}
          </span>
        </Detail>
        {task.siteId && <Detail label="Site">{sites.get(task.siteId)?.domain}</Detail>}
        <Detail label="Owner">
          <PersonChip id={task.ownerId} />
        </Detail>
        <Detail label="Reviewer">{task.reviewerId ? <PersonChip id={task.reviewerId} /> : 'None'}</Detail>
        <Detail label="Start">{task.startDay ? formatDay(task.startDay) : '—'}</Detail>
        <Detail label="Due">
          {task.dueDay ? formatDay(task.dueDay) : '—'}
          {task.moved && task.firstDueDay && (
            <span className="block text-xs text-warn">Moved from {formatDay(task.firstDueDay)}</span>
          )}
        </Detail>
        <Detail label="Time">
          {formatMinutes(task.loggedMinutes)}
          {task.estimateMinutes ? ` of ${formatMinutes(task.estimateMinutes)}` : ''}
        </Detail>
        <Detail label="Created by">{person(task.createdById)?.name}</Detail>
      </Card>
      {editing && <TaskFormDialog task={task} onClose={() => setEditing(false)} />}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function PersonChip({ id }: { id: string }) {
  const person = useLookups().people.get(id);
  if (!person) return null;
  return (
    <span className="inline-flex items-center gap-2">
      <Avatar initials={person.initials} name={person.name} size="sm" />
      {person.name}
    </span>
  );
}

function ActionBar({ task, onEdit }: { task: TaskView; onEdit: () => void }) {
  const navigate = useNavigate();
  const action = useTaskAction(task.id);
  const tomorrow = useMoveToTomorrow(task.id);
  const archive = useArchiveTask(task.id);
  const [sendingBack, setSendingBack] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const run = (name: TaskAction) => {
    if (name === 'send_back') return setSendingBack(true);
    action.mutate({ action: name }, { onError: toastError });
  };
  const primary: TaskAction[] = ['complete', 'approve', 'start', 'reopen'];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {task.permissions.actions.map((name) => (
        <Button
          key={name}
          variant={primary.includes(name) && name === task.permissions.actions[0] ? 'primary' : 'secondary'}
          loading={action.isPending && action.variables.action === name}
          onClick={() => run(name)}
        >
          {TASK_ACTION_LABELS[name]}
        </Button>
      ))}
      {task.permissions.canEdit && task.status !== 'done' && (
        <Button
          variant="ghost"
          loading={tomorrow.isPending}
          onClick={() =>
            tomorrow.mutate(undefined, {
              onSuccess: () => toast.success('Moved to tomorrow.'),
              onError: toastError,
            })
          }
        >
          <CalendarClock className="size-4" /> Tomorrow
        </Button>
      )}
      <Menu
        trigger={
          <Button variant="ghost" size="icon" aria-label="More actions">
            <MoreHorizontal className="size-4" />
          </Button>
        }
        items={[
          ...(task.permissions.canEdit ? [{ label: 'Edit', onSelect: onEdit }] : []),
          ...(task.permissions.canArchive
            ? [
                {
                  label: task.archived ? 'Restore' : 'Archive',
                  onSelect: () => archive.mutate(!task.archived, { onError: toastError }),
                },
              ]
            : []),
          ...(task.permissions.canDelete
            ? [{ label: 'Delete forever', danger: true, onSelect: () => setDeleting(true) }]
            : []),
        ]}
      />
      {sendingBack && (
        <SendBackDialog taskId={task.id} code={task.code} onClose={() => setSendingBack(false)} />
      )}
      {deleting && (
        <DeleteDialog
          task={task}
          onClose={() => setDeleting(false)}
          onDeleted={() => void navigate('/tasks')}
        />
      )}
    </div>
  );
}

function DeleteDialog({
  task,
  onClose,
  onDeleted,
}: {
  task: TaskView;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const remove = useDeleteTask(task.id);
  const [confirm, setConfirm] = useState('');
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Delete ${task.code} forever?`}
      description="The task, its subtasks and its history disappear from every screen. Archive it instead if you may need it again."
      footer={
        <Button
          variant="danger"
          disabled={confirm !== 'DELETE'}
          loading={remove.isPending}
          onClick={() =>
            remove.mutate(undefined, {
              onSuccess: () => {
                toast.success(`${task.code} deleted.`);
                onDeleted();
              },
              onError: toastError,
            })
          }
        >
          Delete forever
        </Button>
      }
    >
      <Field label="Type DELETE to confirm">
        {(props) => <Input {...props} value={confirm} onChange={(event) => setConfirm(event.target.value)} />}
      </Field>
    </Dialog>
  );
}

function Subtasks({ task }: { task: TaskView }) {
  const me = useMe();
  const { people } = useLookups();
  const add = useAddSubtask(task.id);
  const update = useUpdateSubtask(task.id);
  const remove = useRemoveSubtask(task.id);
  const [title, setTitle] = useState('');
  const editable = task.permissions.canEdit;
  if (!editable && task.subtasks.length === 0) return null;

  return (
    <Card>
      <h2 className="mb-2 font-semibold">
        Subtasks{' '}
        {task.subtasks.length > 0 && (
          <span className="text-sm font-normal text-ink-muted">
            {task.subtasksDone}/{task.subtaskCount}
          </span>
        )}
      </h2>
      <ul className="divide-y divide-line">
        {task.subtasks.map((subtask) => (
          <li key={subtask.id} className="flex items-center gap-3 py-2">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              aria-label={`${subtask.title} done`}
              checked={subtask.done}
              disabled={!editable}
              onChange={(event) =>
                update.mutate({ subtaskId: subtask.id, done: event.target.checked }, { onError: toastError })
              }
            />
            <span className={subtask.done ? 'flex-1 text-ink-muted line-through' : 'flex-1'}>
              {subtask.title}
            </span>
            {subtask.required && <Badge tone="accent">Required</Badge>}
            {subtask.ownerId && subtask.ownerId !== me.id && (
              <span className="text-xs text-ink-muted">{people.get(subtask.ownerId)?.name}</span>
            )}
            {subtask.estimateMinutes ? (
              <span className="text-xs text-ink-muted">{formatMinutes(subtask.estimateMinutes)}</span>
            ) : null}
            {editable && (
              <Menu
                trigger={
                  <Button variant="ghost" size="icon" aria-label={`Options for ${subtask.title}`}>
                    <MoreHorizontal className="size-4" />
                  </Button>
                }
                items={[
                  {
                    label: subtask.required ? 'Make optional' : 'Make required',
                    onSelect: () =>
                      update.mutate(
                        { subtaskId: subtask.id, required: !subtask.required },
                        { onError: toastError },
                      ),
                  },
                  {
                    label: 'Assign to me',
                    onSelect: () =>
                      update.mutate({ subtaskId: subtask.id, ownerId: me.id }, { onError: toastError }),
                  },
                  {
                    label: 'Remove',
                    danger: true,
                    icon: <Trash2 className="size-4" />,
                    onSelect: () => remove.mutate(subtask.id, { onError: toastError }),
                  },
                ]}
              />
            )}
          </li>
        ))}
      </ul>
      {editable && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim()) return;
            add.mutate({ title }, { onSuccess: () => setTitle(''), onError: toastError });
          }}
        >
          <Input
            aria-label="New subtask"
            placeholder="Add a subtask"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <Button
            type="submit"
            variant="secondary"
            size="icon"
            aria-label="Add subtask"
            loading={add.isPending}
          >
            <Plus className="size-4" />
          </Button>
        </form>
      )}
    </Card>
  );
}

function History({ task }: { task: TaskView }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const history = useTaskHistory(task.id, open);
  return (
    <Card>
      <button type="button" className="font-semibold" onClick={() => setOpen(!open)} aria-expanded={open}>
        History {open ? '▾' : '▸'}
      </button>
      {open && (
        <div className="mt-3">
          <QueryView query={history}>
            {(entries) => (
              <ol className="space-y-2 text-sm">
                {entries.map((entry) => (
                  <li key={entry.id} className="flex gap-3">
                    <span className="w-36 shrink-0 text-xs text-ink-muted">
                      {formatDateTime(entry.at, me.timeZone)}
                    </span>
                    <span>
                      {entry.summary}
                      {typeof entry.after?.note === 'string' && (
                        <span className="block text-ink-muted">“{entry.after.note}”</span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </QueryView>
        </div>
      )}
    </Card>
  );
}
