import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select } from '@/components/ui/Field';
import { useBoot, useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { useUseSop } from './libraryApi';

/** SOP-02: make a task from an SOP; its steps become subtasks. */
export function UseSopDialog({
  sopId,
  title,
  onClose,
  defaultDueDay,
}: {
  sopId: string;
  title: string;
  onClose: () => void;
  defaultDueDay?: string;
}) {
  const boot = useBoot();
  const me = useMe();
  const navigate = useNavigate();
  const use = useUseSop();
  const [departmentId, setDepartmentId] = useState(me.departmentId ?? boot.departments[0]?.id ?? '');
  const [siteId, setSiteId] = useState('');
  const [dueDay, setDueDay] = useState(defaultDueDay ?? '');
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Use "${title}"`}
      description="Creates a task for you with the SOP's steps as subtasks."
      footer={
        <Button
          loading={use.isPending}
          disabled={!departmentId}
          onClick={() =>
            use.mutate(
              { id: sopId, departmentId, siteId: siteId || null, dueDay: dueDay || null },
              {
                onSuccess: (task) => {
                  toast.success(`${task.code} created`);
                  onClose();
                  void navigate(`/tasks/${task.id}`);
                },
                onError: toastError,
              },
            )
          }
        >
          Create task
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Department">
          {(props) => (
            <Select
              {...props}
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setSiteId('');
              }}
            >
              {boot.departments
                .filter((item) => !item.archived)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Site">
          {(props) => (
            <Select {...props} value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">No site</option>
              {boot.sites
                .filter((site) => site.departmentId === departmentId)
                .map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.domain}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Due">
          {(props) => (
            <Input
              {...props}
              type="date"
              value={dueDay}
              onChange={(event) => setDueDay(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
