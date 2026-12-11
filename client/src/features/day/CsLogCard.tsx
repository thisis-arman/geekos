import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { useMyCsLog, useSaveCsLog } from '@/features/sites/sitesApi';
import { toastError } from '@/lib/forms';

const FIELDS = [
  { key: 'chats', label: 'Chats' },
  { key: 'firstReplyMinutes', label: 'Avg first reply (min)' },
  { key: 'ordersConfirmed', label: 'Orders confirmed' },
  { key: 'complaints', label: 'Complaints' },
] as const;

/** DAY-07: today's customer service numbers, for people who answer chats. Starts folded. */
export function CsLogCard({ day }: { day: string }) {
  const log = useMyCsLog(day);
  const save = useSaveCsLog();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<(typeof FIELDS)[number]['key'], string>>({
    chats: '',
    firstReplyMinutes: '',
    ordersConfirmed: '',
    complaints: '',
  });
  useEffect(() => {
    if (!log.data) return;
    setOpen(true);
    setForm({
      chats: String(log.data.chats),
      firstReplyMinutes: log.data.firstReplyMinutes?.toString() ?? '',
      ordersConfirmed: String(log.data.ordersConfirmed),
      complaints: String(log.data.complaints),
    });
  }, [log.data]);
  if (!open)
    return (
      <button type="button" className="text-sm text-accent hover:underline" onClick={() => setOpen(true)}>
        + Log customer service for today
      </button>
    );
  const n = (value: string) => Math.max(0, Number(value) || 0);
  return (
    <Card>
      <h2 className="mb-2 font-semibold">Customer service today</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {FIELDS.map((field) => (
          <label key={field.key} className="text-xs text-ink-muted">
            {field.label}
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={form[field.key]}
              onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
            />
          </label>
        ))}
        <Button
          className="self-end"
          loading={save.isPending}
          onClick={() =>
            save.mutate(
              {
                day,
                chats: n(form.chats),
                firstReplyMinutes: form.firstReplyMinutes === '' ? null : n(form.firstReplyMinutes),
                ordersConfirmed: n(form.ordersConfirmed),
                complaints: n(form.complaints),
              },
              { onSuccess: () => toast.success('Saved'), onError: toastError },
            )
          }
        >
          Save
        </Button>
      </div>
    </Card>
  );
}
