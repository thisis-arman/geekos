import { LEAVE_KIND_LABELS, LEAVE_KINDS, type LeaveKind } from '@geekos/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useBoot, useIsManager, useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { useRequestLeave } from './leaveApi';

/** LEAVE-01/02: ask for leave; Owner and Admin can also book it for someone else. */
export function RequestLeaveDialog({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const boot = useBoot();
  const isManager = useIsManager();
  const request = useRequestLeave();
  const [userId, setUserId] = useState(me.id);
  const [startDay, setStart] = useState('');
  const [endDay, setEnd] = useState('');
  const [kind, setKind] = useState<LeaveKind>('annual');
  const [note, setNote] = useState('');
  const forOther = userId !== me.id;
  const submit = () =>
    request.mutate(
      {
        startDay,
        endDay: endDay || startDay,
        kind,
        ...(note.trim() ? { note } : {}),
        ...(forOther ? { userId } : {}),
      },
      {
        onSuccess: (leave) => {
          toast.success(
            leave.status === 'approved'
              ? `Leave booked: ${leave.workingDays} working days`
              : `Request sent: ${leave.workingDays} working days`,
          );
          onClose();
        },
        onError: toastError,
      },
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={forOther ? 'Book leave' : 'Request leave'}
      description={
        forOther
          ? 'Leave you book for someone is approved at once.'
          : 'Days off and holidays are not counted.'
      }
      footer={
        <Button loading={request.isPending} disabled={!startDay} onClick={submit}>
          {forOther ? 'Book leave' : 'Send request'}
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {isManager && (
          <Field label="Person" className="sm:col-span-2">
            {(props) => (
              <Select {...props} value={userId} onChange={(event) => setUserId(event.target.value)}>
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
        )}
        <Field label="First day">
          {(props) => (
            <Input
              {...props}
              type="date"
              required
              value={startDay}
              onChange={(event) => setStart(event.target.value)}
            />
          )}
        </Field>
        <Field label="Last day">
          {(props) => (
            <Input
              {...props}
              type="date"
              min={startDay}
              value={endDay || startDay}
              onChange={(event) => setEnd(event.target.value)}
            />
          )}
        </Field>
        <Field label="Kind" className="sm:col-span-2">
          {(props) => (
            <Select {...props} value={kind} onChange={(event) => setKind(event.target.value as LeaveKind)}>
              {LEAVE_KINDS.map((value) => (
                <option key={value} value={value}>
                  {LEAVE_KIND_LABELS[value]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Note (optional)" className="sm:col-span-2">
          {(props) => (
            <Textarea {...props} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
