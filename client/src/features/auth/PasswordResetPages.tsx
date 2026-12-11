import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, passwordProblem } from '@geekos/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { api } from '@/lib/api';
import { showFormError } from '@/lib/forms';
import { AuthLayout } from './AuthLayout';

/** AUTH-04 step 1: always shows the same message, whether or not the email is known. */
export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const request = useMutation({
    mutationFn: (email: string) => api.post<void>('/auth/password/forgot', { email }),
  });
  const form = useForm<z.input<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const submit = form.handleSubmit(async ({ email }) => {
    try {
      await request.mutateAsync(email);
      setSent(true);
    } catch (error) {
      showFormError(error, form.setError, ['email']);
    }
  });

  if (sent) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle="If the address belongs to a GeekOS account, a link to choose a new password is on its way. It works for 30 minutes."
      >
        <Link to="/login" className="text-sm text-accent hover:underline">
          Back to sign in
        </Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Forgot password" subtitle="We will email you a link to choose a new one.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email" error={form.formState.errors.email?.message}>
          {(props) => (
            <Input {...props} type="email" autoComplete="username" autoFocus {...form.register('email')} />
          )}
        </Field>
        <Button type="submit" className="w-full justify-center" loading={request.isPending}>
          Send link
        </Button>
        <p className="text-center text-sm">
          <Link to="/login" className="text-accent hover:underline">
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

const newPasswordForm = z
  .object({ newPassword: z.string(), confirm: z.string() })
  .superRefine((values, context) => {
    const problem = passwordProblem(values.newPassword);
    if (problem) context.addIssue({ code: 'custom', path: ['newPassword'], message: problem });
    if (values.newPassword !== values.confirm)
      context.addIssue({ code: 'custom', path: ['confirm'], message: 'The passwords do not match.' });
  });

/** AUTH-04 step 2: the page the emailed link opens. */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const reset = useMutation({
    mutationFn: (newPassword: string) => api.post<void>('/auth/password/reset', { token, newPassword }),
  });
  const form = useForm<z.infer<typeof newPasswordForm>>({
    resolver: zodResolver(newPasswordForm),
    defaultValues: { newPassword: '', confirm: '' },
  });

  const submit = form.handleSubmit(async ({ newPassword }) => {
    try {
      await reset.mutateAsync(newPassword);
      toast.success('Password changed. Please sign in.');
      await navigate('/login', { replace: true });
    } catch (error) {
      showFormError(error, form.setError, ['newPassword']);
    }
  });

  return (
    <AuthLayout title="Choose a new password" subtitle="At least 10 characters. Avoid common passwords.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <NewPasswordFields form={form} />
        <Button type="submit" className="w-full justify-center" loading={reset.isPending}>
          Save password
        </Button>
      </form>
    </AuthLayout>
  );
}

function NewPasswordFields({ form }: { form: ReturnType<typeof useForm<z.infer<typeof newPasswordForm>>> }) {
  return (
    <>
      <Field label="New password" error={form.formState.errors.newPassword?.message}>
        {(props) => (
          <Input {...props} type="password" autoComplete="new-password" {...form.register('newPassword')} />
        )}
      </Field>
      <Field label="Repeat new password" error={form.formState.errors.confirm?.message}>
        {(props) => (
          <Input {...props} type="password" autoComplete="new-password" {...form.register('confirm')} />
        )}
      </Field>
    </>
  );
}
