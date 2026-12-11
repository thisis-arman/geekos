import { SOP_STATUSES, type SopStep, type SopView } from '@geekos/shared';
import { ArrowLeft, Pencil, Play, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge, QueryView } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/Layout';
import { useBoot, useLookups, useMe } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { formatMinutes, formatRelative } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useDeleteSop, useSaveSop, useSop, useSopVersion } from './libraryApi';
import { cleanSteps } from './steps';
import { StepsEditor } from './StepsEditor';
import { UseSopDialog } from './UseSopDialog';

/** One SOP: read it, use it, edit it, compare versions (SOP-01–03). */
export function SopPage() {
  const { id = '' } = useParams();
  const sop = useSop(id);
  return <QueryView query={sop}>{(data) => <SopDetail key={data.version} sop={data} />}</QueryView>;
}

function SopDetail({ sop }: { sop: SopView }) {
  const me = useMe();
  const navigate = useNavigate();
  const { people } = useLookups();
  const remove = useDeleteSop();
  const [editing, setEditing] = useState(false);
  const [using, setUsing] = useState(false);
  const [compare, setCompare] = useState<number | null>(null);
  const total = sop.steps.reduce((sum, step) => sum + (step.estimateMinutes ?? 0), 0);
  if (editing) return <SopEditor sop={sop} onDone={() => setEditing(false)} />;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/library" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Library
      </Link>
      <PageHeader
        title={sop.title}
        subtitle={`${sop.category} · version ${sop.version} · ${people.get(sop.ownerId)?.name ?? ''} · used ${sop.usedCount} times`}
        actions={
          <div className="flex gap-2">
            <Button onClick={() => setUsing(true)}>
              <Play className="size-4" /> Use as task
            </Button>
            {sop.canEdit && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-4" /> Edit
              </Button>
            )}
            {sop.canDelete && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete SOP"
                onClick={() =>
                  window.confirm(`Delete "${sop.title}"?`) &&
                  remove.mutate(sop.id, { onSuccess: () => void navigate('/library'), onError: toastError })
                }
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        }
      />
      {sop.status === 'draft' && <Badge tone="warn">Draft: only Leads and Admins see it</Badge>}
      {sop.summary && <p className="text-ink-muted">{sop.summary}</p>}
      {sop.steps.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">
            Steps{' '}
            {total > 0 && <span className="font-normal text-ink-muted">· about {formatMinutes(total)}</span>}
          </h2>
          <StepList steps={sop.steps} />
        </Card>
      )}
      {sop.body && (
        <Card>
          <div className="text-sm leading-relaxed whitespace-pre-wrap">{sop.body}</div>
        </Card>
      )}
      {sop.versions.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">Earlier versions</h2>
          <ul className="space-y-1 text-sm">
            {sop.versions.map((row) => (
              <li key={row.version} className="flex items-center gap-2">
                <span>Version {row.version}</span>
                <span className="text-ink-muted">
                  · {people.get(row.editedById)?.name} replaced it{' '}
                  {formatRelative(row.createdAt, me.timeZone)}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto"
                  onClick={() => setCompare(compare === row.version ? null : row.version)}
                >
                  {compare === row.version ? 'Hide' : 'Compare'}
                </Button>
              </li>
            ))}
          </ul>
          {compare !== null && <VersionCompare sop={sop} version={compare} />}
        </Card>
      )}
      {using && <UseSopDialog sopId={sop.id} title={sop.title} onClose={() => setUsing(false)} />}
    </div>
  );
}

function StepList({ steps }: { steps: SopStep[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm">
      {steps.map((step, index) => (
        <li key={index}>
          {step.title}
          {step.required && <span className="ml-1 text-xs text-bad">required</span>}
          {step.estimateMinutes && (
            <span className="ml-1 text-xs text-ink-muted">{formatMinutes(step.estimateMinutes)}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** SOP-03: old and current text side by side; lines only on one side are highlighted. */
function VersionCompare({ sop, version }: { sop: SopView; version: number }) {
  const old = useSopVersion(sop.id, version);
  return (
    <QueryView query={old}>
      {(data) => {
        const asLines = (title: string, body: string, steps: SopStep[]) => [
          `# ${title}`,
          ...steps.map((step, index) => `${index + 1}. ${step.title}${step.required ? ' (required)' : ''}`),
          ...body.split('\n'),
        ];
        const before = asLines(data.title, data.body, data.steps);
        const after = asLines(sop.title, sop.body, sop.steps);
        return (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <DiffColumn title={`Version ${version}`} lines={before} other={after} tone="bad" />
            <DiffColumn title={`Now (version ${sop.version})`} lines={after} other={before} tone="good" />
          </div>
        );
      }}
    </QueryView>
  );
}

function DiffColumn({
  title,
  lines,
  other,
  tone,
}: {
  title: string;
  lines: string[];
  other: string[];
  tone: 'good' | 'bad';
}) {
  const otherSet = new Set(other);
  return (
    <div className="rounded-xl border border-line">
      <p className="border-b border-line px-3 py-2 text-xs font-semibold">{title}</p>
      <pre className="overflow-x-auto p-3 text-xs leading-5 whitespace-pre-wrap">
        {lines.map((line, index) => (
          <div
            key={index}
            className={cn(!otherSet.has(line) && (tone === 'good' ? 'bg-good/15' : 'bg-bad/15'))}
          >
            {line || ' '}
          </div>
        ))}
      </pre>
    </div>
  );
}

/** Create or edit an SOP. Saving a live SOP keeps the previous version. */
export function SopEditor({ sop, onDone }: { sop?: SopView; onDone: (id?: string) => void }) {
  const boot = useBoot();
  const save = useSaveSop(sop?.id ?? null);
  const [title, setTitle] = useState(sop?.title ?? '');
  const [category, setCategory] = useState(sop?.category ?? 'General');
  const [departmentId, setDepartmentId] = useState(sop?.departmentId ?? '');
  const [status, setStatus] = useState(sop?.status ?? 'draft');
  const [summary, setSummary] = useState(sop?.summary ?? '');
  const [body, setBody] = useState(sop?.body ?? '');
  const [steps, setSteps] = useState<SopStep[]>(sop?.steps ?? []);
  const submit = () =>
    save.mutate(
      {
        title,
        category,
        departmentId: departmentId || null,
        status,
        summary,
        body,
        steps: cleanSteps(steps),
      },
      {
        onSuccess: (saved) => {
          toast.success(sop?.status === 'live' ? `Saved as version ${saved.version}` : 'SOP saved');
          onDone(saved.id);
        },
        onError: toastError,
      },
    );
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title={sop ? `Edit ${sop.title}` : 'New SOP'}
        actions={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onDone()}>
              Cancel
            </Button>
            <Button loading={save.isPending} disabled={title.trim().length < 2} onClick={submit}>
              Save
            </Button>
          </div>
        }
      />
      <Card className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          {(props) => <Input {...props} value={title} onChange={(event) => setTitle(event.target.value)} />}
        </Field>
        <Field label="Category">
          {(props) => (
            <Input {...props} value={category} onChange={(event) => setCategory(event.target.value)} />
          )}
        </Field>
        <Field label="Department">
          {(props) => (
            <Select {...props} value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
              <option value="">Everyone</option>
              {boot.departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Status">
          {(props) => (
            <Select
              {...props}
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
            >
              {SOP_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value === 'live' ? 'Live' : 'Draft'}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Summary" className="sm:col-span-2">
          {(props) => (
            <Textarea
              {...props}
              rows={2}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
            />
          )}
        </Field>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Steps (become subtasks)</h2>
        <StepsEditor steps={steps} onChange={setSteps} />
      </Card>
      <Card>
        <Field label="Full text" hint="Use # for headings, - for bullets and 1. for numbered steps.">
          {(props) => (
            <Textarea {...props} rows={14} value={body} onChange={(event) => setBody(event.target.value)} />
          )}
        </Field>
      </Card>
    </div>
  );
}
