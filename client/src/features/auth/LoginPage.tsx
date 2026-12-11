import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, mfaCodeSchema } from '@geekos/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Checkbox, Field, Input } from '@/components/ui/Field';
import { showFormError } from '@/lib/forms';
import { AuthLayout } from './AuthLayout';
import { useLogin, useLoginMfa } from './authApi';

type LoginForm = z.input<typeof loginSchema>;

/** AUTH-01 and AUTH-07: password first, then the authenticator code when it is turned on. */
export function LoginPage() {
  const [step, setStep] = useState<'password' | 'code'>('password');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const queryClient = useQueryClient();

  const finish = async () => {
    queryClient.clear();
    const next = params.get('next');
    await navigate(next?.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true });
  };

  return step === 'password' ? (
    <PasswordStep onMfa={() => setStep('code')} onDone={finish} />
  ) : (
    <CodeStep onDone={finish} onBack={() => setStep('password')} />
  );
}

function PasswordStep({ onMfa, onDone }: { onMfa: () => void; onDone: () => Promise<void> }) {
  const login = useLogin();
  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      const result = await login.mutateAsync(loginSchema.parse(values));
      if (result.status === 'mfa_required') onMfa();
      else await onDone();
    } catch (error) {
      showFormError(error, form.setError, ['email', 'password']);
    }
  });

  return (
    <AuthLayout title="Sign in" subtitle="Use your work email.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email?.message}>
          {(props) => (
            <Input {...props} type="email" autoComplete="username" autoFocus {...form.register('email')} />
          )}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(props) => (
            <Input
              {...props}
              type="password"
              autoComplete="current-password"
              {...form.register('password')}
            />
          )}
        </Field>
        <div className="flex items-center justify-between">
          <Checkbox label="Remember me for 30 days" {...form.register('rememberMe')} />
        </div>
        <Button type="submit" className="w-full justify-center" loading={login.isPending}>
          Sign in
        </Button>
        <p className="text-center text-sm">
          <Link to="/forgot-password" className="text-accent hover:underline">
            Forgot password?
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

const codeForm = z.object({ code: mfaCodeSchema });

function CodeStep({ onDone, onBack }: { onDone: () => Promise<void>; onBack: () => void }) {
  const verify = useLoginMfa();
  const form = useForm<z.infer<typeof codeForm>>({
    resolver: zodResolver(codeForm),
    defaultValues: { code: '' },
  });

  const submit = form.handleSubmit(async ({ code }) => {
    try {
      await verify.mutateAsync(code);
      await onDone();
    } catch (error) {
      showFormError(error, form.setError, ['code']);
    }
  });

  return (
    <AuthLayout
      title="Two-step sign-in"
      subtitle="Enter the 6-digit code from your authenticator app, or a recovery code."
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Code" error={form.formState.errors.code?.message}>
          {(props) => (
            <Input
              {...props}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              {...form.register('code')}
            />
          )}
        </Field>
        <Button type="submit" className="w-full justify-center" loading={verify.isPending}>
          Continue
        </Button>
        <Button variant="ghost" className="w-full justify-center" onClick={onBack}>
          Back
        </Button>
      </form>
    </AuthLayout>
  );
}
