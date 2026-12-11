import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, type TaskPriority, type TaskView } from '@geekos/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { ApiError } from '@/lib/api';
import { useBoot, useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { useCreateTask, useUpdateTask } from './tasksApi';

export interface TaskDefaults {
  departmentId?: string;
  siteId?: string;
  ownerId?: string;
  dueDay?: string;
}

/** TASK-01: create a task, or edit one. Subtasks are typed one per line when creating. */
export function TaskFormDialog({
  task,
  defaults,
  onClose,
}: {
  task?: TaskView;
  defaults?: TaskDefaults;
  onClose: () => void;
}) {
  const boot = useBoot();
  const me = useMe();
  const navigate = useNavigate();
  const create = useCreateTask();
  const update = useUpdateTask(task?.id ?? '');
  const departments = boot.departments.filter((department) => !department.archived);
  const people = boot.people.filter((person) => person.status === 'active');

  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [departmentId, setDepartmentId] = useState(
    task?.departmentId ?? defaults?.departmentId ?? me.departmentId ?? departments[0]?.id ?? '',
  );
  const [siteId, setSiteId] = useState(task?.siteId ?? defaults?.siteId ?? '');
  const [ownerId, setOwnerId] = useState(task?.ownerId ?? defaults?.ownerId ?? me.id);
  const [reviewerId, setReviewerId] = useState(task?.reviewerId ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'normal');
  const [estimateHours, setEstimateHours] = useState(
    task?.estimateMinutes ? String(task.estimateMinutes / 60) : '',
  );
  const [startDay, setStartDay] = useState(task?.startDay ?? '');
  const [dueDay, setDueDay] = useState(task?.dueDay ?? defaults?.dueDay ?? '');
  const [subtasks, setSubtasks] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const sites = boot.sites.filter((site) => site.departmentId === departmentId && site.active);

  const submit = async () => {
    const fields = {
      title,
      description: description.trim() || null,
      departmentId,
      siteId: siteId || null,
      ownerId,
      reviewerId: reviewerId || null,
      priority,
      estimateMinutes: estimateHours ? Math.round(Number(estimateHours) * 60) : null,
      startDay: startDay || null,
      dueDay: dueDay || null,
    };
    try {
      setErrors({});
      if (task) {
        await update.mutateAsync(fields);
        toast.success('Task saved.');
        onClose();
      } else {
        const lines = subtasks
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        const created = await create.mutateAsync({
          ...fields,
          subtasks: lines.map((line) => ({ title: line })),
        });
        toast.success(`${created?.code ?? 'Task'} created.`);
        onClose();
        if (created) await navigate(`/tasks/${created.id}`);
      }
    } catch (error) {
      if (error instanceof ApiError && error.details?.length)
        setErrors(Object.fromEntries(error.details.map((detail) => [detail.field, detail.message])));
      else if (error instanceof ApiError && error.field) setErrors({ [error.field]: error.message });
      else toastError(error);
    }
  };

  return (
    <Dialog
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={task ? `Edit ${task.code}` : 'New task'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={create.isPending || update.isPending}>
            {task ? 'Save' : 'Create task'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" error={errors.title} className="sm:col-span-2">
          {(props) => (
            <Input {...props} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} />
          )}
        </Field>
        <Field label="Details" hint="Markdown works." error={errors.description} className="sm:col-span-2">
          {(props) => (
            <Textarea
              {...props}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          )}
        </Field>
        <Field label="Department" error={errors.departmentId}>
          {(props) => (
            <Select
              {...props}
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setSiteId('');
              }}
            >
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Site" error={errors.siteId}>
          {(props) => (
            <Select {...props} value={siteId} onChange={(event) => setSiteId(event.target.value)}>
              <option value="">No site</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.domain}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Owner" error={errors.ownerId}>
          {(props) => (
            <Select {...props} value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Reviewer" hint="Checks the work before it counts as done." error={errors.reviewerId}>
          {(props) => (
            <Select {...props} value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
              <option value="">No review</option>
              {people
                .filter((person) => person.id !== ownerId)
                .map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Priority">
          {(props) => (
            <Select
              {...props}
              value={priority}
              onChange={(event) => setPriority(event.target.value as TaskPriority)}
            >
              {TASK_PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {TASK_PRIORITY_LABELS[value]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Estimate (hours)" error={errors.estimateMinutes}>
          {(props) => (
            <Input
              {...props}
              type="number"
              min="0"
              step="0.25"
              value={estimateHours}
              onChange={(event) => setEstimateHours(event.target.value)}
            />
          )}
        </Field>
        <Field label="Start" error={errors.startDay}>
          {(props) => (
            <Input
              {...props}
              type="date"
              value={startDay}
              onChange={(event) => setStartDay(event.target.value)}
            />
          )}
        </Field>
        <Field label="Due" error={errors.dueDay}>
          {(props) => (
            <Input
              {...props}
              type="date"
              value={dueDay}
              onChange={(event) => setDueDay(event.target.value)}
            />
          )}
        </Field>
        {!task && (
          <Field label="Subtasks" hint="One per line." className="sm:col-span-2">
            {(props) => (
              <Textarea {...props} value={subtasks} onChange={(event) => setSubtasks(event.target.value)} />
            )}
          </Field>
        )}
      </div>
    </Dialog>
  );
}
