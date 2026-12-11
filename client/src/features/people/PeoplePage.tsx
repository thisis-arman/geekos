import { ROLE_LABELS, type PersonSummary } from '@geekos/shared';
import { MoreHorizontal, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Badge, EmptyState, QueryView } from '@/components/ui/Feedback';
import { Field, Input, Select } from '@/components/ui/Field';
import { Avatar, PageHeader } from '@/components/ui/Layout';
import { Menu } from '@/components/ui/Menu';
import { useIsManager, useLookups, useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { CompensationDialog } from './CompensationDialog';
import { PersonDialog } from './PersonDialog';
import { usePeopleList, usePerson, useSetActive, useSetTemporaryPassword } from './peopleApi';

/** PPL-01: the people directory, with management actions for Owners and Admins. */
export function PeoplePage() {
  const isManager = useIsManager();
  const { departments } = useLookups();
  const [status, setStatus] = useState<'active' | 'inactive' | 'all'>('active');
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const people = usePeopleList(status);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (people.data ?? []).filter(
      (person) =>
        (!needle ||
          person.name.toLowerCase().includes(needle) ||
          (person.title ?? '').toLowerCase().includes(needle)) &&
        (!departmentId || person.departmentId === departmentId),
    );
  }, [people.data, search, departmentId]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="People"
        subtitle="Everyone on the team, by department."
        actions={
          isManager && (
            <Button onClick={() => setAdding(true)}>
              <Plus className="size-4" /> Add person
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            aria-label="Search people"
            placeholder="Search by name or title"
            className="pl-9"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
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
        {isManager && (
          <Select
            aria-label="Status"
            className="w-auto"
            value={status}
            onChange={(event) => setStatus(event.target.value as typeof status)}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">Everyone</option>
          </Select>
        )}
      </div>

      <QueryView query={people}>
        {() =>
          visible.length === 0 ? (
            <EmptyState title="No one matches">Try another search or department.</EmptyState>
          ) : (
            <Card className="p-0">
              <ul className="divide-y divide-line">
                {visible.map((person) => (
                  <PersonRow key={person.id} person={person} onEdit={() => setEditingId(person.id)} />
                ))}
              </ul>
            </Card>
          )
        }
      </QueryView>

      {adding && <PersonDialog person={null} open={adding} onOpenChange={setAdding} />}
      {editingId && <EditPerson id={editingId} onClose={() => setEditingId(null)} />}
    </div>
  );
}

function EditPerson({ id, onClose }: { id: string; onClose: () => void }) {
  const person = usePerson(id);
  if (!person.data) return null;
  return <PersonDialog person={person.data} open onOpenChange={(open) => !open && onClose()} />;
}

function PersonRow({ person, onEdit }: { person: PersonSummary; onEdit: () => void }) {
  const me = useMe();
  const isManager = useIsManager();
  const { departments } = useLookups();
  const department = person.departmentId ? departments.get(person.departmentId) : undefined;
  const setActive = useSetActive(person.id);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const canAdminister =
    isManager && (me.role === 'owner' || (person.role !== 'owner' && person.role !== 'admin'));

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Avatar initials={person.initials} name={person.name} />
      <Link to={`/people/${person.id}`} className="min-w-0 flex-1 hover:underline">
        <span className="block truncate font-semibold">{person.name}</span>
        <span className="block truncate text-sm text-ink-muted">
          {person.title ?? ROLE_LABELS[person.role]}
        </span>
      </Link>
      {department && (
        <span className="hidden items-center gap-1.5 text-sm text-ink-soft sm:flex">
          <span className="size-2.5 rounded-full" style={{ background: department.color }} aria-hidden />
          {department.name}
        </span>
      )}
      <Badge tone={person.role === 'owner' || person.role === 'admin' ? 'accent' : 'neutral'}>
        {ROLE_LABELS[person.role]}
      </Badge>
      {person.status === 'inactive' && <Badge tone="warn">Inactive</Badge>}
      {(canAdminister || me.role === 'owner') && (
        <Menu
          trigger={
            <Button variant="ghost" size="icon" aria-label={`Actions for ${person.name}`}>
              <MoreHorizontal className="size-4" />
            </Button>
          }
          items={[
            ...(canAdminister
              ? [
                  { label: 'Edit', onSelect: onEdit },
                  ...(person.id !== me.id
                    ? [{ label: 'Set temporary password', onSelect: () => setPasswordOpen(true) }]
                    : []),
                  person.status === 'active'
                    ? {
                        label: 'Deactivate',
                        danger: true,
                        onSelect: () =>
                          setActive.mutate(false, {
                            onSuccess: () => toast.success(`${person.name} can no longer sign in.`),
                            onError: toastError,
                          }),
                      }
                    : {
                        label: 'Reactivate',
                        onSelect: () =>
                          setActive.mutate(true, {
                            onSuccess: () => toast.success(`${person.name} can sign in again.`),
                            onError: toastError,
                          }),
                      },
                ]
              : []),
            ...(me.role === 'owner'
              ? [{ label: 'Growth path and pay', onSelect: () => setPayOpen(true) }]
              : []),
          ]}
        />
      )}
      {passwordOpen && <TemporaryPasswordDialog person={person} onClose={() => setPasswordOpen(false)} />}
      {payOpen && <CompensationDialog person={person} onClose={() => setPayOpen(false)} />}
    </li>
  );
}

function TemporaryPasswordDialog({ person, onClose }: { person: PersonSummary; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const save = useSetTemporaryPassword(person.id);
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Temporary password for ${person.name}`}
      description="They are signed out everywhere and must choose their own password at the next sign-in."
      footer={
        <Button
          loading={save.isPending}
          onClick={() =>
            save.mutate(password, {
              onSuccess: () => {
                toast.success('Temporary password set.');
                onClose();
              },
              onError: toastError,
            })
          }
        >
          Set password
        </Button>
      }
    >
      <Field label="Temporary password" hint="At least 10 characters.">
        {(props) => (
          <Input
            {...props}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        )}
      </Field>
    </Dialog>
  );
}
