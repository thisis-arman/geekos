import { zodResolver } from '@hookform/resolvers/zod';
import { passwordProblem } from '@geekos/shared';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { showFormError } from '@/lib/forms';
import { useChangePassword } from './authApi';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string(),
    confirm: z.string(),
  })
  .superRefine((values, context) => {
    const problem = passwordProblem(values.newPassword);
    if (problem) context.addIssue({ code: 'custom', path: ['newPassword'], message: problem });
    if (values.newPassword !== values.confirm)
      context.addIssue({ code: 'custom', path: ['confirm'], message: 'The passwords do not match.' });
  });

/** AUTH-03 (and AUTH-05 at first sign-in). Other devices are signed out afterwards. */
export function ChangePasswordForm({
  onDone,
  submitLabel = 'Change password',
}: {
  onDone: () => void;
  submitLabel?: string;
}) {
  const change = useChangePassword();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      await change.mutateAsync({ currentPassword, newPassword });
      form.reset();
      onDone();
    } catch (error) {
      showFormError(error, form.setError, ['currentPassword', 'newPassword']);
    }
  });

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Current password" error={errors.currentPassword?.message}>
        {(props) => (
          <Input
            {...props}
            type="password"
            autoComplete="current-password"
            {...form.register('currentPassword')}
          />
        )}
      </Field>
      <Field label="New password" hint="At least 10 characters." error={errors.newPassword?.message}>
        {(props) => (
          <Input {...props} type="password" autoComplete="new-password" {...form.register('newPassword')} />
        )}
      </Field>
      <Field label="Repeat new password" error={errors.confirm?.message}>
        {(props) => (
          <Input {...props} type="password" autoComplete="new-password" {...form.register('confirm')} />
        )}
      </Field>
      <Button type="submit" loading={change.isPending}>
        {submitLabel}
      </Button>
    </form>
  );
}
