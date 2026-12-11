import { SITE_HEALTH, type SiteView } from '@geekos/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { Badge, EmptyState } from '@/components/ui/Feedback';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useBoot, useLookups } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { useSaveSite } from './orgApi';

export const HEALTH_LABELS = { on_track: 'On track', at_risk: 'At risk', behind: 'Behind' } as const;
export const HEALTH_TONES = { on_track: 'good', at_risk: 'warn', behind: 'bad' } as const;

/** ORG-03 */
export function SitesSettings() {
  const { sites } = useBoot();
  const { departments, people } = useLookups();
  const [editing, setEditing] = useState<SiteView | 'new' | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing('new')} disabled={departments.size === 0}>
          <Plus className="size-4" /> Add site
        </Button>
      </div>
      {sites.length === 0 ? (
        <EmptyState title="No sites yet">
          {departments.size === 0
            ? 'Add a department first, then its websites.'
            : 'Add the websites each department works on.'}
        </EmptyState>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {sites.map((site) => {
              const department = departments.get(site.departmentId);
              return (
                <li key={site.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ background: department?.color }}
                    aria-hidden
                  />
                  <span className="min-w-40 flex-1">
                    <span className="block font-semibold">{site.domain}</span>
                    <span className="block text-sm text-ink-muted">
                      {department?.name}
                      {site.isClient && ` · client: ${site.clientName ?? 'unnamed'}`}
                      {site.ownerId && ` · ${people.get(site.ownerId)?.name ?? ''}`}
                    </span>
                  </span>
                  <Badge tone={HEALTH_TONES[site.health]}>{HEALTH_LABELS[site.health]}</Badge>
                  {!site.active && <Badge tone="warn">Inactive</Badge>}
                  <Button variant="ghost" size="sm" onClick={() => setEditing(site)}>
                    Edit
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {editing && <SiteDialog site={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SiteDialog({ site, onClose }: { site: SiteView | null; onClose: () => void }) {
  const boot = useBoot();
  const save = useSaveSite(site?.id ?? null);
  const [domain, setDomain] = useState(site?.domain ?? '');
  const [departmentId, setDepartmentId] = useState(site?.departmentId ?? boot.departments[0]?.id ?? '');
  const [ownerId, setOwnerId] = useState(site?.ownerId ?? '');
  const [isClient, setIsClient] = useState(site?.isClient ?? false);
  const [clientName, setClientName] = useState(site?.clientName ?? '');
  const [note, setNote] = useState(site?.note ?? '');
  const [active, setActive] = useState(site?.active ?? true);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={site ? `Edit ${site.domain}` : 'Add a site'}
      footer={
        <Button
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              {
                domain,
                departmentId,
                ownerId: ownerId || null,
                isClient,
                clientName: isClient ? clientName || null : null,
                note: note || null,
                active,
              },
              {
                onSuccess: () => {
                  toast.success('Site saved.');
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
        <Field label="Domain" hint="e.g. homecore.ae">
          {(props) => <Input {...props} value={domain} onChange={(event) => setDomain(event.target.value)} />}
        </Field>
        <Field label="Department">
          {(props) => (
            <Select {...props} value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
              {boot.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Owner (fills the numbers)">
          {(props) => (
            <Select {...props} value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              <option value="">Nobody yet</option>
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
        <div className="flex flex-col justify-end gap-2 pb-1">
          <Checkbox
            label="Client site"
            checked={isClient}
            onChange={(event) => setIsClient(event.target.checked)}
          />
          <Checkbox label="Active" checked={active} onChange={(event) => setActive(event.target.checked)} />
        </div>
        {isClient && (
          <Field label="Client name" className="sm:col-span-2">
            {(props) => (
              <Input {...props} value={clientName} onChange={(event) => setClientName(event.target.value)} />
            )}
          </Field>
        )}
        <Field label="Note" className="sm:col-span-2">
          {(props) => (
            <Textarea
              {...props}
              className="min-h-16"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}

export { SITE_HEALTH };
