import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Textarea } from '@/components/ui/Field';
import { toastError } from '@/lib/forms';
import { useTaskAction } from './tasksApi';

/** REV-02: sending work back always says what to change. */
export function SendBackDialog({
  taskId,
  code,
  onClose,
}: {
  taskId: string;
  code: string;
  onClose: () => void;
}) {
  const action = useTaskAction(taskId);
  const [note, setNote] = useState('');
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Send ${code} back`}
      description="Tell the owner what to change. They get the note with the task."
      footer={
        <Button
          disabled={!note.trim()}
          loading={action.isPending}
          onClick={() =>
            action.mutate({ action: 'send_back', note }, { onSuccess: onClose, onError: toastError })
          }
        >
          Send back
        </Button>
      }
    >
      <Field label="What needs to change">
        {(props) => (
          <Textarea {...props} autoFocus value={note} onChange={(event) => setNote(event.target.value)} />
        )}
      </Field>
    </Dialog>
  );
}
