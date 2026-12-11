import { zodResolver } from '@hookform/resolvers/zod';
import { ROLE_LABELS, ROLES, type PersonView, type Role } from '@geekos/shared';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useBoot, useMe } from '@/lib/boot';
import { WEEKDAY_NAMES } from '@/lib/format';
import { showFormError } from '@/lib/forms';
import { useCreatePerson, useUpdatePerson } from './peopleApi';

/** The form works in friendly units (hours, comma lists) and converts to the API's shape on save. */
const formSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name'),
  email: z.email('Enter a valid email'),
  role: z.enum(ROLES),
  title: z.string(),
  departmentId: z.string(),
  timeZone: z.string().min(1),
  weeklyHours: z.coerce.number<number>().min(0).max(80),
  workDays: z.array(z.coerce.number<number>()),
  annualLeaveDays: z.coerce.number<number>().int().min(0).max(60),
  holidayGroups: z.string(),
  mission: z.string(),
  responsibilities: z.string(),
  temporaryPassword: z.string(),
});
type FormValues = z.infer<typeof formSchema>;

const TIME_ZONES = ['Asia/Dhaka', 'Asia/Dubai', 'Asia/Kolkata', 'Europe/London', 'UTC'];

export function PersonDialog({
  person,
  open,
  onOpenChange,
}: {
  person: PersonView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const boot = useBoot();
  const me = useMe();
  const create = useCreatePerson();
  const update = useUpdatePerson(person?.id ?? '');
  const defaultWorkDays = [0, 1, 2, 3, 4, 5, 6].filter((day) => !boot.settings.weekendDays.includes(day));
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    values: {
      name: person?.name ?? '',
      email: person?.email ?? '',
      role: person?.role ?? 'member',
      title: person?.title ?? '',
      departmentId: person?.departmentId ?? '',
      timeZone: person?.timeZone ?? boot.settings.defaultTimeZone,
      weeklyHours: (person?.weeklyMinutes ?? 2400) / 60,
      workDays: person?.workDays ?? defaultWorkDays,
      annualLeaveDays: person?.annualLeaveDays ?? 14,
      holidayGroups: person?.holidayGroups.join(', ') ?? '',
      mission: person?.mission ?? '',
      responsibilities: person?.responsibilities.join('\n') ?? '',
      temporaryPassword: '',
    },
  });
  const { errors } = form.formState;
  const roles: Role[] = me.role === 'owner' ? [...ROLES] : ['lead', 'member'];

  const submit = form.handleSubmit(async (values) => {
    const payload = {
      name: values.name,
      email: values.email,
      role: values.role,
      title: values.title || undefined,
      departmentId: values.departmentId || null,
      timeZone: values.timeZone,
      weeklyMinutes: Math.round(values.weeklyHours * 60),
      workDays: values.workDays.map(Number),
      annualLeaveDays: values.annualLeaveDays,
      holidayGroups: values.holidayGroups
        .split(',')
        .map((group) => group.trim().toLowerCase())
        .filter(Boolean),
      mission: values.mission || undefined,
      responsibilities: values.responsibilities
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    };
    try {
      if (person) {
        await update.mutateAsync(payload);
        toast.success(`${values.name} saved.`);
      } else {
        await create.mutateAsync({ ...payload, temporaryPassword: values.temporaryPassword });
        toast.success(`${values.name} added. Share the temporary password with them in person.`);
      }
      onOpenChange(false);
    } catch (error) {
      showFormError(error, form.setError, [
        'name',
        'email',
        'role',
        'departmentId',
        'timeZone',
        'temporaryPassword',
      ]);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={person ? `Edit ${person.name}` : 'Add a person'}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} loading={create.isPending || update.isPending}>
            {person ? 'Save' : 'Add person'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Name" error={errors.name?.message}>
          {(props) => <Input {...props} {...form.register('name')} />}
        </Field>
        <Field label="Work email" error={errors.email?.message}>
          {(props) => <Input {...props} type="email" {...form.register('email')} />}
        </Field>
        <Field label="Role" error={errors.role?.message}>
          {(props) => (
            <Select {...props} {...form.register('role')}>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Job title">{(props) => <Input {...props} {...form.register('title')} />}</Field>
        <Field label="Department" error={errors.departmentId?.message}>
          {(props) => (
            <Select {...props} {...form.register('departmentId')}>
              <option value="">No department</option>
              {boot.departments
                .filter((department) => !department.archived)
                .map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Time zone" error={errors.timeZone?.message}>
          {(props) => (
            <Select {...props} {...form.register('timeZone')}>
              {[...new Set([...TIME_ZONES, form.getValues('timeZone')])].map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Hours per week" error={errors.weeklyHours?.message}>
          {(props) => <Input {...props} type="number" step="0.5" {...form.register('weeklyHours')} />}
        </Field>
        <Field label="Annual leave days" error={errors.annualLeaveDays?.message}>
          {(props) => <Input {...props} type="number" {...form.register('annualLeaveDays')} />}
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium text-ink-soft">Working days</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_NAMES.map((name, day) => (
              <label
                key={name}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm has-checked:border-accent has-checked:bg-accent-soft"
              >
                <input type="checkbox" value={day} className="accent-accent" {...form.register('workDays')} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Holiday groups" hint="Comma separated, e.g. bangladesh" className="sm:col-span-2">
          {(props) => <Input {...props} {...form.register('holidayGroups')} />}
        </Field>
        <Field label="Mission" className="sm:col-span-2">
          {(props) => <Textarea {...props} className="min-h-16" {...form.register('mission')} />}
        </Field>
        <Field label="Responsibilities" hint="One per line" className="sm:col-span-2">
          {(props) => <Textarea {...props} {...form.register('responsibilities')} />}
        </Field>
        {!person && (
          <Field
            label="Temporary password"
            hint="At least 10 characters. They choose their own at first sign-in."
            error={errors.temporaryPassword?.message}
            className="sm:col-span-2"
          >
            {(props) => (
              <Input {...props} autoComplete="new-password" {...form.register('temporaryPassword')} />
            )}
          </Field>
        )}
      </form>
    </Dialog>
  );
}
