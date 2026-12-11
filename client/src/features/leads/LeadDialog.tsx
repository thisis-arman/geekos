import { CURRENCIES, toLocalDay, type Currency, type LeadView, type PipelineView } from '@geekos/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useBoot, useLookups, useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { useCreateLead, useDeleteLead, useUpdateLead } from './leadsApi';

const orNull = (value: string) => value.trim() || null;

/** LEAD-01: add or edit a lead. */
export function LeadDialog({
  departmentId,
  pipeline,
  lead,
  onClose,
}: {
  departmentId: string;
  pipeline: PipelineView;
  lead?: LeadView;
  onClose: () => void;
}) {
  const me = useMe();
  const boot = useBoot();
  const { people, sites } = useLookups();
  const create = useCreateLead();
  const update = useUpdateLead();
  const remove = useDeleteLead();
  const [form, setForm] = useState({
    receivedDay: lead?.receivedDay ?? toLocalDay(new Date(), me.timeZone),
    name: lead?.customer.name ?? '',
    phone: lead?.customer.phone ?? '',
    email: lead?.customer.email ?? '',
    area: lead?.area ?? '',
    job: lead?.job ?? '',
    amount: lead?.value ? String(lead.value.amount) : '',
    currency: (lead?.value?.currency ?? boot.settings.leadCurrency) as Currency,
    partner: lead?.partner ?? '',
    stageKey: lead?.stageKey ?? pipeline.stages[0]?.key ?? '',
    siteId: lead?.siteId ?? '',
    ownerId: lead?.ownerId ?? me.id,
    followUpDay: lead?.followUpDay ?? '',
    note: lead?.note ?? '',
  });
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const departmentSites = [...sites.values()].filter((site) => site.departmentId === departmentId);
  const team = [...people.values()].filter(
    (person) => person.departmentId === departmentId && person.status === 'active',
  );
  const body = {
    receivedDay: form.receivedDay,
    customer: { name: form.name.trim(), phone: orNull(form.phone), email: orNull(form.email) },
    area: orNull(form.area),
    job: orNull(form.job),
    value: form.amount ? { amount: Number(form.amount), currency: form.currency } : null,
    partner: orNull(form.partner),
    stageKey: form.stageKey,
    siteId: form.siteId || null,
    ownerId: form.ownerId || null,
    followUpDay: form.followUpDay || null,
    note: orNull(form.note),
  };
  const save = () =>
    lead
      ? update.mutate({ id: lead.id, input: body }, { onSuccess: onClose, onError: toastError })
      : create.mutate({ ...body, departmentId }, { onSuccess: onClose, onError: toastError });
  return (
    <Dialog
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={lead ? 'Edit lead' : 'New lead'}
      footer={
        <>
          {lead && pipeline.canEdit && (
            <Button
              variant="ghost"
              className="mr-auto text-bad"
              loading={remove.isPending}
              onClick={() =>
                window.confirm('Delete this lead?') &&
                remove.mutate(lead.id, { onSuccess: onClose, onError: toastError })
              }
            >
              Delete
            </Button>
          )}
          <Button loading={create.isPending || update.isPending} disabled={!form.name.trim()} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Customer">
          {(props) => (
            <Input {...props} value={form.name} onChange={(event) => set({ name: event.target.value })} />
          )}
        </Field>
        <Field label="Received">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={form.receivedDay}
              onChange={(event) => set({ receivedDay: event.target.value })}
            />
          )}
        </Field>
        <Field label="Phone">
          {(props) => (
            <Input
              {...props}
              type="tel"
              value={form.phone}
              onChange={(event) => set({ phone: event.target.value })}
            />
          )}
        </Field>
        <Field label="Email">
          {(props) => (
            <Input
              {...props}
              type="email"
              value={form.email}
              onChange={(event) => set({ email: event.target.value })}
            />
          )}
        </Field>
        <Field label="Area">
          {(props) => (
            <Input {...props} value={form.area} onChange={(event) => set({ area: event.target.value })} />
          )}
        </Field>
        <Field label="Source site">
          {(props) => (
            <Select {...props} value={form.siteId} onChange={(event) => set({ siteId: event.target.value })}>
              <option value="">None</option>
              {departmentSites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.domain}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Job" className="sm:col-span-2">
          {(props) => (
            <Input {...props} value={form.job} onChange={(event) => set({ job: event.target.value })} />
          )}
        </Field>
        <Field label="Value">
          {(props) => (
            <div className="flex gap-2">
              <Input
                {...props}
                type="number"
                min={0}
                value={form.amount}
                onChange={(event) => set({ amount: event.target.value })}
              />
              <Select
                aria-label="Currency"
                className="w-24"
                value={form.currency}
                onChange={(event) => set({ currency: event.target.value as Currency })}
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency}>{currency}</option>
                ))}
              </Select>
            </div>
          )}
        </Field>
        <Field label="Partner" hint="Who the job was sent to, if anyone.">
          {(props) => (
            <Input
              {...props}
              value={form.partner}
              onChange={(event) => set({ partner: event.target.value })}
            />
          )}
        </Field>
        <Field label="Stage">
          {(props) => (
            <Select
              {...props}
              value={form.stageKey}
              onChange={(event) => set({ stageKey: event.target.value })}
            >
              {pipeline.stages.map((stage) => (
                <option key={stage.key} value={stage.key}>
                  {stage.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Owner">
          {(props) => (
            <Select
              {...props}
              value={form.ownerId}
              onChange={(event) => set({ ownerId: event.target.value })}
            >
              <option value="">Nobody yet</option>
              {team.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Follow up on">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={form.followUpDay}
              onChange={(event) => set({ followUpDay: event.target.value })}
            />
          )}
        </Field>
        <Field label="Note" className="sm:col-span-2">
          {(props) => (
            <Textarea
              {...props}
              rows={3}
              value={form.note}
              onChange={(event) => set({ note: event.target.value })}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
