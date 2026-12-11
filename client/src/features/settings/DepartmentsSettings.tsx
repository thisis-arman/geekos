import { type DepartmentView } from '@geekos/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Badge, EmptyState } from '@/components/ui/Feedback';
import { Field, Input, Select } from '@/components/ui/Field';
import { useBoot, useLookups } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { useArchiveDepartment, useSaveDepartment } from './orgApi';

/** ORG-02 */
export function DepartmentsSettings() {
  const { departments } = useBoot();
  const { people } = useLookups();
  const archive = useArchiveDepartment();
  const [editing, setEditing] = useState<DepartmentView | 'new' | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" /> Add department
        </Button>
      </div>
      {departments.length === 0 ? (
        <EmptyState title="No departments yet">
          Add one per business line, such as VapeGeek or HomeCore.
        </EmptyState>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {departments.map((department) => (
              <li key={department.id} className="flex items-center gap-3 px-4 py-3">
                <span className="size-4 rounded-full" style={{ background: department.color }} aria-hidden />
                <span className="w-14 font-mono text-sm text-ink-muted">{department.code}</span>
                <span className="flex-1 font-semibold">{department.name}</span>
                <span className="hidden text-sm text-ink-muted sm:block">
                  {department.leadId ? people.get(department.leadId)?.name : 'No lead'}
                </span>
                {department.archived && <Badge tone="warn">Archived</Badge>}
                <Button variant="ghost" size="sm" onClick={() => setEditing(department)}>
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    archive.mutate(
                      { id: department.id, archived: !department.archived },
                      { onError: toastError },
                    )
                  }
                >
                  {department.archived ? 'Restore' : 'Archive'}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && (
        <DepartmentDialog department={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function DepartmentDialog({
  department,
  onClose,
}: {
  department: DepartmentView | null;
  onClose: () => void;
}) {
  const boot = useBoot();
  const save = useSaveDepartment(department?.id ?? null);
  const [name, setName] = useState(department?.name ?? '');
  const [code, setCode] = useState(department?.code ?? '');
  const [color, setColor] = useState(department?.color ?? '#1a47d6');
  const [leadId, setLeadId] = useState(department?.leadId ?? '');
  const [order, setOrder] = useState(department?.order ?? boot.departments.length);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={department ? `Edit ${department.name}` : 'Add a department'}
      footer={
        <Button
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              { name, code, color, leadId: leadId || null, order },
              {
                onSuccess: () => {
                  toast.success('Department saved.');
                  onClose();
                },
                onError: toastError,
              },
            )
          }
        >
          Save
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name">
          {(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} />}
        </Field>
        <Field label="Code" hint="2–4 letters, used in task numbers like VG-12.">
          {(props) => (
            <Input
              {...props}
              value={code}
              maxLength={4}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
          )}
        </Field>
        <Field label="Colour">
          {(props) => (
            <Input
              {...props}
              type="color"
              className="h-10 p-1"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          )}
        </Field>
        <Field label="Order">
          {(props) => (
            <Input
              {...props}
              type="number"
              value={order}
              onChange={(event) => setOrder(Number(event.target.value))}
            />
          )}
        </Field>
        <Field label="Lead" className="sm:col-span-2">
          {(props) => (
            <Select {...props} value={leadId} onChange={(event) => setLeadId(event.target.value)}>
              <option value="">No lead</option>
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
    </Dialog>
  );
}
