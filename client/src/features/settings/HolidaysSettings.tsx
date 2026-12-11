import { HOLIDAY_SCOPE_ALL } from '@geekos/shared';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, QueryView } from '@/components/ui/Feedback';
import { Field, Input } from '@/components/ui/Field';
import { formatDay } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useAddHoliday, useDeleteHoliday, useHolidays } from './orgApi';

/** ORG-04: holidays for everyone or for one holiday group. */
export function HolidaysSettings() {
  const year = new Date().getFullYear();
  const [shownYear, setShownYear] = useState(year);
  const holidays = useHolidays({ from: `${shownYear}-01-01`, to: `${shownYear}-12-31` });
  const add = useAddHoliday();
  const remove = useDeleteHoliday();
  const [day, setDay] = useState('');
  const [name, setName] = useState('');
  const [scope, setScope] = useState(HOLIDAY_SCOPE_ALL);

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="mb-3 font-semibold">Add a holiday</h2>
        <div className="grid gap-3 sm:grid-cols-[160px_1fr_180px_auto] sm:items-end">
          <Field label="Day">
            {(props) => (
              <Input {...props} type="date" value={day} onChange={(event) => setDay(event.target.value)} />
            )}
          </Field>
          <Field label="Name">
            {(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} />}
          </Field>
          <Field label="For" hint='"all" or a group like bangladesh'>
            {(props) => (
              <Input
                {...props}
                list="holiday-groups"
                value={scope}
                onChange={(event) => setScope(event.target.value.trim().toLowerCase())}
              />
            )}
          </Field>
          <datalist id="holiday-groups">
            <option value={HOLIDAY_SCOPE_ALL} />
            <option value="bangladesh" />
            <option value="uae" />
          </datalist>
          <Button
            loading={add.isPending}
            onClick={() =>
              add.mutate(
                { day, name, scope },
                {
                  onSuccess: () => {
                    setName('');
                    toast.success('Holiday added.');
                  },
                  onError: toastError,
                },
              )
            }
          >
            Add
          </Button>
        </div>
      </Card>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setShownYear(shownYear - 1)}>
          ‹
        </Button>
        <span className="font-semibold">{shownYear}</span>
        <Button variant="secondary" size="sm" onClick={() => setShownYear(shownYear + 1)}>
          ›
        </Button>
      </div>
      <QueryView query={holidays} empty={<EmptyState title={`No holidays in ${shownYear}`} />}>
        {(list) => (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {list.map((holiday) => (
                <li key={holiday.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-28 text-sm text-ink-muted">{formatDay(holiday.day)}</span>
                  <span className="flex-1 font-medium">{holiday.name}</span>
                  <span className="text-sm text-ink-muted">
                    {holiday.scope === HOLIDAY_SCOPE_ALL ? 'Everyone' : holiday.scope}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${holiday.name}`}
                    onClick={() => remove.mutate(holiday.id, { onError: toastError })}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </QueryView>
    </div>
  );
}
