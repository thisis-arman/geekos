import { TASK_PRIORITIES, TASK_PRIORITY_LABELS, type TaskPriority } from '@geekos/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { FromSopButton } from '@/features/library/FromSopButton';
import { useCreateTask } from '@/features/tasks/tasksApi';
import { useBoot, useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';

/** DAY-03: add a task for the shown day in one line. "From SOP" joins in checkpoint 12. */
export function QuickAddBar({ day }: { day: string }) {
  const boot = useBoot();
  const me = useMe();
  const create = useCreateTask();
  const [title, setTitle] = useState('');
  const [siteId, setSiteId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [hours, setHours] = useState('');
  const sites = boot.sites.filter((site) => site.active);
  const fallbackDepartment =
    me.departmentId ?? boot.departments.find((department) => !department.archived)?.id;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const site = sites.find((item) => item.id === siteId);
    const departmentId = site?.departmentId ?? fallbackDepartment;
    if (!title.trim() || !departmentId) return;
    create.mutate(
      {
        title,
        departmentId,
        siteId: siteId || null,
        ownerId: me.id,
        priority,
        dueDay: day,
        estimateMinutes: hours ? Math.round(Number(hours) * 60) : null,
        subtasks: [],
      },
      {
        onSuccess: (task) => {
          setTitle('');
          setHours('');
          toast.success(`${task?.code ?? 'Task'} added.`);
        },
        onError: toastError,
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2 rounded-2xl border border-line bg-card p-2">
      <Input
        aria-label="New task"
        placeholder="Add a task for this day…"
        className="min-w-48 flex-1 border-0 shadow-none"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <Select
        aria-label="Site"
        className="w-auto"
        value={siteId}
        onChange={(event) => setSiteId(event.target.value)}
      >
        <option value="">No site</option>
        {sites.map((site) => (
          <option key={site.id} value={site.id}>
            {site.domain}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Priority"
        className="w-auto"
        value={priority}
        onChange={(event) => setPriority(event.target.value as TaskPriority)}
      >
        {TASK_PRIORITIES.map((value) => (
          <option key={value} value={value}>
            {TASK_PRIORITY_LABELS[value]}
          </option>
        ))}
      </Select>
      <Input
        aria-label="Hours"
        placeholder="Hours"
        type="number"
        min="0"
        step="0.25"
        className="w-24"
        value={hours}
        onChange={(event) => setHours(event.target.value)}
      />
      <Button type="submit" loading={create.isPending} disabled={!title.trim()}>
        <Plus className="size-4" /> Add
      </Button>
      <FromSopButton day={day} />
    </form>
  );
}
