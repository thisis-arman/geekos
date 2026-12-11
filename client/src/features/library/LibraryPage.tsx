import {
  RECURRENCE_KINDS,
  RECURRENCE_LABELS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type NoteKind,
  type NoteView,
  type Recurrence,
  type SopStep,
  type TaskPriority,
  type TemplateView,
} from '@geekos/shared';
import { ExternalLink, Pin, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, EmptyState, QueryView } from '@/components/ui/Feedback';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { PageHeader, Tabs } from '@/components/ui/Layout';
import { useBoot, useLookups, useMe } from '@/lib/boot';
import { formatDay, formatRelative } from '@/lib/format';
import { toastError } from '@/lib/forms';
import {
  useCreateNow,
  useDeleteNote,
  useDeleteTemplate,
  useNotes,
  useNoteToTasks,
  useSaveNote,
  useSaveTemplate,
  useSops,
  useTemplates,
} from './libraryApi';
import { SopEditor } from './SopPage';
import { cleanSteps } from './steps';
import { StepsEditor } from './StepsEditor';

type Tab = 'sops' | 'templates' | 'notes';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The library: SOPs, task templates and notes. */
export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab | null) ?? 'sops';
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title="Library" subtitle="How we do things, what repeats, and what we decided." />
      <Tabs
        label="Library section"
        value={tab}
        onChange={(value) => setParams({ tab: value })}
        tabs={[
          { value: 'sops', label: 'SOPs' },
          { value: 'templates', label: 'Templates' },
          { value: 'notes', label: 'Notes' },
        ]}
      />
      {tab === 'sops' && <SopList />}
      {tab === 'templates' && <TemplateList />}
      {tab === 'notes' && <NoteList />}
    </div>
  );
}

const canWrite = (role: string) => role === 'owner' || role === 'admin' || role === 'lead';

function SopList() {
  const me = useMe();
  const navigate = useNavigate();
  const sops = useSops();
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  if (creating)
    return <SopEditor onDone={(id) => (id ? void navigate(`/library/sops/${id}`) : setCreating(false))} />;
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          aria-label="Filter SOPs"
          placeholder="Filter by title or category"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          className="max-w-sm"
        />
        {canWrite(me.role) && (
          <Button className="ml-auto" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New SOP
          </Button>
        )}
      </div>
      <QueryView
        query={sops}
        empty={<EmptyState title="No SOPs yet">Write down how a job is done once, and reuse it.</EmptyState>}
      >
        {(list) => (
          <div className="grid gap-3 sm:grid-cols-2">
            {list
              .filter((sop) => `${sop.title} ${sop.category}`.toLowerCase().includes(q.toLowerCase()))
              .map((sop) => (
                <Link
                  key={sop.id}
                  to={`/library/sops/${sop.id}`}
                  className="rounded-card border border-line bg-card p-4 hover:border-accent"
                >
                  <div className="flex items-start gap-2">
                    <h3 className="flex-1 font-semibold">{sop.title}</h3>
                    {sop.status === 'draft' && <Badge tone="warn">Draft</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-muted">
                    {sop.summary || `${sop.stepCount} steps`}
                  </p>
                  <p className="mt-2 text-xs text-ink-muted">
                    {sop.category} · v{sop.version} · used {sop.usedCount}×
                  </p>
                </Link>
              ))}
          </div>
        )}
      </QueryView>
    </div>
  );
}

/** Switching the repeat kind starts from a sensible weekday or month day. */
function defaultRecurrence(kind: Recurrence['kind']): Recurrence {
  if (kind === 'weekly') return { kind, weekday: 0 };
  if (kind === 'monthly') return { kind, monthDay: 1 };
  return { kind };
}

function describeRecurrence(recurrence: Recurrence): string {
  if (recurrence.kind === 'weekly') return `Every ${WEEKDAYS[recurrence.weekday ?? 0]}`;
  if (recurrence.kind === 'monthly') return `Monthly on day ${recurrence.monthDay}`;
  return RECURRENCE_LABELS[recurrence.kind];
}

function TemplateList() {
  const me = useMe();
  const navigate = useNavigate();
  const templates = useTemplates();
  const createNow = useCreateNow();
  const remove = useDeleteTemplate();
  const { people, departments } = useLookups();
  const [editing, setEditing] = useState<TemplateView | 'new' | null>(null);
  return (
    <div className="space-y-3">
      {canWrite(me.role) && (
        <div className="flex justify-end">
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> New template
          </Button>
        </div>
      )}
      <QueryView
        query={templates}
        empty={
          <EmptyState title="No templates yet">
            Templates make the same task again, by hand or on a schedule.
          </EmptyState>
        }
      >
        {(list) => (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {list.map((template) => (
                <li key={template.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {template.title}
                      {!template.active && <Badge className="ml-2">Paused</Badge>}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {departments.get(template.departmentId)?.name} · {people.get(template.ownerId)?.name} ·{' '}
                      {describeRecurrence(template.recurrence)}
                      {template.nextRunDay && template.active && ` · next ${formatDay(template.nextRunDay)}`}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={createNow.isPending}
                    onClick={() =>
                      createNow.mutate(template.id, {
                        onSuccess: (task) => {
                          toast.success(`${task.code} created`);
                          void navigate(`/tasks/${task.id}`);
                        },
                        onError: toastError,
                      })
                    }
                  >
                    Create now
                  </Button>
                  {template.canEdit && (
                    <Button size="sm" variant="ghost" onClick={() => setEditing(template)}>
                      Edit
                    </Button>
                  )}
                  {template.canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        window.confirm(`Delete "${template.title}"?`) &&
                        remove.mutate(template.id, { onError: toastError })
                      }
                    >
                      Delete
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </QueryView>
      {editing && (
        <TemplateDialog template={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function TemplateDialog({ template, onClose }: { template?: TemplateView; onClose: () => void }) {
  const boot = useBoot();
  const me = useMe();
  const sops = useSops();
  const save = useSaveTemplate(template?.id ?? null);
  const [title, setTitle] = useState(template?.title ?? '');
  const [departmentId, setDepartmentId] = useState(
    template?.departmentId ?? me.departmentId ?? boot.departments[0]?.id ?? '',
  );
  const [siteId, setSiteId] = useState(template?.siteId ?? '');
  const [ownerId, setOwnerId] = useState(template?.ownerId ?? me.id);
  const [sopId, setSopId] = useState(template?.sopId ?? '');
  const [steps, setSteps] = useState<SopStep[]>(template?.steps ?? []);
  const [priority, setPriority] = useState<TaskPriority>(template?.priority ?? 'normal');
  const [hours, setHours] = useState(template?.estimateMinutes ? String(template.estimateMinutes / 60) : '');
  const [recurrence, setRecurrence] = useState<Recurrence>(template?.recurrence ?? { kind: 'none' });
  const [active, setActive] = useState(template?.active ?? true);
  const submit = () =>
    save.mutate(
      {
        title,
        departmentId,
        siteId: siteId || null,
        ownerId,
        sopId: sopId || null,
        steps: sopId ? [] : cleanSteps(steps),
        priority,
        estimateMinutes: hours ? Math.round(Number(hours) * 60) : null,
        recurrence,
        active,
      },
      {
        onSuccess: () => {
          toast.success('Template saved');
          onClose();
        },
        onError: toastError,
      },
    );
  return (
    <Dialog
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={template ? 'Edit template' : 'New template'}
      footer={
        <Button loading={save.isPending} disabled={title.trim().length < 2} onClick={submit}>
          Save
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          {(props) => <Input {...props} value={title} onChange={(event) => setTitle(event.target.value)} />}
        </Field>
        <Field label="Department">
          {(props) => (
            <Select
              {...props}
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setSiteId('');
              }}
            >
              {boot.departments
                .filter((item) => !item.archived)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Site">
          {(props) => (
            <Select {...props} value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">No site</option>
              {boot.sites
                .filter((site) => site.departmentId === departmentId)
                .map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.domain}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Owner">
          {(props) => (
            <Select {...props} value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              {boot.people
                .filter((person) => person.status === 'active')
                .map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Priority">
          {(props) => (
            <Select
              {...props}
              value={priority}
              onChange={(event) => setPriority(event.target.value as TaskPriority)}
            >
              {TASK_PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {TASK_PRIORITY_LABELS[value]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Estimate (hours)">
          {(props) => (
            <Input
              {...props}
              type="number"
              min={0}
              step={0.25}
              value={hours}
              onChange={(event) => setHours(event.target.value)}
            />
          )}
        </Field>
        <Field label="Repeat">
          {(props) => (
            <Select
              {...props}
              value={recurrence.kind}
              onChange={(event) => setRecurrence(defaultRecurrence(event.target.value as Recurrence['kind']))}
            >
              {RECURRENCE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {RECURRENCE_LABELS[kind]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {recurrence.kind === 'weekly' && (
          <Field label="On">
            {(props) => (
              <Select
                {...props}
                value={recurrence.weekday}
                onChange={(event) => setRecurrence({ kind: 'weekly', weekday: Number(event.target.value) })}
              >
                {WEEKDAYS.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {recurrence.kind === 'monthly' && (
          <Field label="Day of month (1–28)">
            {(props) => (
              <Input
                {...props}
                type="number"
                min={1}
                max={28}
                value={recurrence.monthDay}
                onChange={(event) => setRecurrence({ kind: 'monthly', monthDay: Number(event.target.value) })}
              />
            )}
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />{' '}
          Active (recurring tasks are created)
        </label>
        <Field label="Steps from an SOP" className="sm:col-span-2">
          {(props) => (
            <Select {...props} value={sopId} onChange={(event) => setSopId(event.target.value)}>
              <option value="">No SOP: use the steps below</option>
              {(sops.data ?? []).map((sop) => (
                <option key={sop.id} value={sop.id}>
                  {sop.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {!sopId && (
          <div className="sm:col-span-2">
            <StepsEditor steps={steps} onChange={setSteps} />
          </div>
        )}
      </div>
    </Dialog>
  );
}

const NOTE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pinned', label: 'Pinned' },
  { value: 'meeting', label: 'Meetings' },
  { value: 'idea', label: 'Ideas' },
  { value: 'link', label: 'Links' },
  { value: 'mine', label: 'Mine' },
] as const;
type NoteFilter = (typeof NOTE_FILTERS)[number]['value'];
const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  note: 'Note',
  meeting: 'Meeting',
  idea: 'Idea',
  link: 'Link',
};

function NoteList() {
  const me = useMe();
  const [filter, setFilter] = useState<NoteFilter>('all');
  const notes = useNotes(filter);
  const [editing, setEditing] = useState<NoteView | 'new' | null>(null);
  const [toTasks, setToTasks] = useState<NoteView | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs label="Note filter" value={filter} onChange={setFilter} tabs={[...NOTE_FILTERS]} />
        <Button className="ml-auto" onClick={() => setEditing('new')}>
          <Plus className="size-4" /> New note
        </Button>
      </div>
      <QueryView
        query={notes}
        empty={
          <EmptyState title="No notes here">Meeting notes, ideas and useful links live here.</EmptyState>
        }
      >
        {(list) => (
          <div className="grid gap-3 md:grid-cols-2">
            {list.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                timeZone={me.timeZone}
                onEdit={() => setEditing(note)}
                onTasks={() => setToTasks(note)}
              />
            ))}
          </div>
        )}
      </QueryView>
      {editing && (
        <NoteDialog note={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      )}
      {toTasks && <NoteTasksDialog note={toTasks} onClose={() => setToTasks(null)} />}
    </div>
  );
}

function NoteCard({
  note,
  timeZone,
  onEdit,
  onTasks,
}: {
  note: NoteView;
  timeZone: string;
  onEdit: () => void;
  onTasks: () => void;
}) {
  const author = useLookups().people.get(note.authorId);
  const remove = useDeleteNote();
  return (
    <Card>
      <div className="flex items-start gap-2">
        {note.pinned && <Pin className="mt-1 size-4 text-accent" aria-label="Pinned" />}
        <h3 className="flex-1 font-semibold">{note.title}</h3>
        <Badge>{NOTE_KIND_LABELS[note.kind]}</Badge>
      </div>
      {note.url && (
        <a
          href={note.url}
          target="_blank"
          rel="noreferrer noopener"
          className="mt-1 flex items-center gap-1 truncate text-sm text-accent hover:underline"
        >
          <ExternalLink className="size-3" /> {note.url}
        </a>
      )}
      {note.body && <p className="mt-2 line-clamp-6 text-sm whitespace-pre-wrap">{note.body}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
        <span>
          {author?.name} · {formatRelative(note.updatedAt, timeZone)}
        </span>
        {note.kind === 'meeting' && note.body && (
          <button type="button" className="text-accent hover:underline" onClick={onTasks}>
            Make tasks
          </button>
        )}
        {note.canEdit && (
          <button type="button" className="hover:text-ink" onClick={onEdit}>
            Edit
          </button>
        )}
        {note.canEdit && (
          <button
            type="button"
            className="hover:text-bad"
            onClick={() =>
              window.confirm('Delete this note?') && remove.mutate(note.id, { onError: toastError })
            }
          >
            Delete
          </button>
        )}
      </div>
    </Card>
  );
}

function NoteDialog({ note, onClose }: { note?: NoteView; onClose: () => void }) {
  const save = useSaveNote(note?.id ?? null);
  const [kind, setKind] = useState<NoteKind>(note?.kind ?? 'note');
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [url, setUrl] = useState(note?.url ?? '');
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={note ? 'Edit note' : 'New note'}
      footer={
        <Button
          loading={save.isPending}
          disabled={!title.trim()}
          onClick={() =>
            save.mutate(
              { kind, title, body, url: url.trim() || null, pinned },
              { onSuccess: onClose, onError: toastError },
            )
          }
        >
          Save
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Kind">
          {(props) => (
            <Select {...props} value={kind} onChange={(event) => setKind(event.target.value as NoteKind)}>
              {Object.entries(NOTE_KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Title">
          {(props) => <Input {...props} value={title} onChange={(event) => setTitle(event.target.value)} />}
        </Field>
        <Field label="Link (https)">
          {(props) => (
            <Input
              {...props}
              type="url"
              placeholder="https://"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
            />
          )}
        </Field>
        <Field label="Text">
          {(props) => (
            <Textarea {...props} rows={8} value={body} onChange={(event) => setBody(event.target.value)} />
          )}
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} /> Pin
          to the top
        </label>
      </div>
    </Dialog>
  );
}

/** NOTE-02: tick lines of a meeting note to turn them into tasks. */
function NoteTasksDialog({ note, onClose }: { note: NoteView; onClose: () => void }) {
  const boot = useBoot();
  const me = useMe();
  const make = useNoteToTasks();
  const lines = note.body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length >= 2);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [departmentId, setDepartmentId] = useState(me.departmentId ?? boot.departments[0]?.id ?? '');
  const [ownerId, setOwnerId] = useState(me.id);
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Make tasks from this note"
      footer={
        <Button
          loading={make.isPending}
          disabled={picked.size === 0}
          onClick={() =>
            make.mutate(
              { id: note.id, lines: [...picked].map((index) => lines[index] ?? ''), departmentId, ownerId },
              {
                onSuccess: (result) => {
                  toast.success(`${result.created} tasks created`);
                  onClose();
                },
                onError: toastError,
              },
            )
          }
        >
          Create {picked.size || ''} tasks
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Department">
            {(props) => (
              <Select
                {...props}
                value={departmentId}
                onChange={(event) => setDepartmentId(event.target.value)}
              >
                {boot.departments
                  .filter((item) => !item.archived)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
          <Field label="Owner">
            {(props) => (
              <Select {...props} value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
                {boot.people
                  .filter((person) => person.status === 'active')
                  .map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        </div>
        <ul className="space-y-1">
          {lines.map((line, index) => (
            <li key={index}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={picked.has(index)}
                  onChange={(event) =>
                    setPicked((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.add(index);
                      else next.delete(index);
                      return next;
                    })
                  }
                />
                {line}
              </label>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
