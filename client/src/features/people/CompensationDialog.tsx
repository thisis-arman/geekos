import { CURRENCIES, type Currency, type PersonSummary } from '@geekos/shared';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { LoadingRows } from '@/components/ui/Feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { toastError } from '@/lib/forms';
import { useCompensation, useSaveCompensation } from './peopleApi';

/** GRW-01: the Owner sets salary, cap and growth note. Nobody else ever receives these values. */
export function CompensationDialog({ person, onClose }: { person: PersonSummary; onClose: () => void }) {
  const compensation = useCompensation(person.id, true);
  const save = useSaveCompensation(person.id);
  const [salary, setSalary] = useState('');
  const [cap, setCap] = useState('');
  const [currency, setCurrency] = useState<Currency>('BDT');
  const [capByDay, setCapByDay] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const data = compensation.data;
    if (!data) return;
    setSalary(data.salary ? String(data.salary.amount) : '');
    setCap(data.salaryCap ? String(data.salaryCap.amount) : '');
    setCurrency(data.salary?.currency ?? 'BDT');
    setCapByDay(data.capByDay ?? '');
    setNote(data.growthNote ?? '');
  }, [compensation.data]);

  const money = (value: string) => (value.trim() ? { amount: Number(value), currency } : null);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Growth path · ${person.name}`}
      description="Visible only to you and to them."
      footer={
        <Button
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              {
                salary: money(salary),
                salaryCap: money(cap),
                capByDay: capByDay || null,
                growthNote: note.trim() || null,
              },
              {
                onSuccess: () => {
                  toast.success('Saved.');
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
      {compensation.isPending ? (
        <LoadingRows rows={3} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Monthly salary now">
            {(props) => (
              <Input
                {...props}
                type="number"
                min="0"
                value={salary}
                onChange={(event) => setSalary(event.target.value)}
              />
            )}
          </Field>
          <Field label="Currency">
            {(props) => (
              <Select
                {...props}
                value={currency}
                onChange={(event) => setCurrency(event.target.value as Currency)}
              >
                {CURRENCIES.map((code) => (
                  <option key={code}>{code}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Salary cap">
            {(props) => (
              <Input
                {...props}
                type="number"
                min="0"
                value={cap}
                onChange={(event) => setCap(event.target.value)}
              />
            )}
          </Field>
          <Field label="Cap reached by">
            {(props) => (
              <Input
                {...props}
                type="date"
                value={capByDay}
                onChange={(event) => setCapByDay(event.target.value)}
              />
            )}
          </Field>
          <Field label="Growth note" className="sm:col-span-2">
            {(props) => (
              <Textarea {...props} value={note} onChange={(event) => setNote(event.target.value)} />
            )}
          </Field>
        </div>
      )}
    </Dialog>
  );
}
