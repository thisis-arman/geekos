import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dialog } from '@/components/ui/Dialog';
import { LoadingRows } from '@/components/ui/Feedback';
import { Field, Input } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/Layout';
import { useMe } from '@/lib/boot';
import { formatRelative } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useLogout, useMfaDisable, useRevokeSession, useSessions } from './authApi';
import { ChangePasswordForm } from './ChangePasswordForm';
import { NotificationPrefsCard } from '@/features/notifications/NotificationPrefsCard';
import { MfaSetup } from './MfaSetup';

/** Account: password, two-step sign-in, devices, sign out (AUTH-02, AUTH-03, AUTH-07). */
export function AccountPage() {
  const me = useMe();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Account" subtitle={`${me.name} · ${me.email}`} />
      <Card>
        <h2 className="mb-4 font-semibold">Change password</h2>
        <ChangePasswordForm
          onDone={() => toast.success('Password changed. Other devices were signed out.')}
        />
      </Card>
      <NotificationPrefsCard />
      <TwoStepCard />
      <DevicesCard />
    </div>
  );
}

function TwoStepCard() {
  const me = useMe();
  const [setupOpen, setSetupOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [password, setPassword] = useState('');
  const disable = useMfaDisable();

  return (
    <Card>
      <h2 className="font-semibold">Two-step sign-in</h2>
      <p className="mt-1 text-sm text-ink-muted">
        {me.mfaEnabled
          ? 'On. You enter a code from your authenticator app after your password.'
          : 'Off. Turn it on to protect your account if your password leaks.'}
      </p>
      <div className="mt-4">
        {me.mfaEnabled ? (
          me.role !== 'owner' && (
            <Button variant="secondary" onClick={() => setDisableOpen(true)}>
              Turn off
            </Button>
          )
        ) : (
          <Button onClick={() => setSetupOpen(true)}>Turn on</Button>
        )}
      </div>
      <Dialog open={setupOpen} onOpenChange={setSetupOpen} title="Turn on two-step sign-in">
        <MfaSetup onDone={() => setSetupOpen(false)} />
      </Dialog>
      <Dialog
        open={disableOpen}
        onOpenChange={setDisableOpen}
        title="Turn off two-step sign-in"
        footer={
          <Button
            variant="danger"
            loading={disable.isPending}
            onClick={() =>
              disable.mutate(password, {
                onSuccess: () => {
                  setDisableOpen(false);
                  toast.success('Two-step sign-in is off.');
                },
                onError: toastError,
              })
            }
          >
            Turn off
          </Button>
        }
      >
        <Field label="Your password">
          {(props) => (
            <Input
              {...props}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
      </Dialog>
    </Card>
  );
}

function DevicesCard() {
  const me = useMe();
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <Card>
      <h2 className="font-semibold">Signed-in devices</h2>
      <div className="mt-3">
        {sessions.isPending ? (
          <LoadingRows rows={2} />
        ) : (
          <ul className="divide-y divide-line">
            {sessions.data?.map((session) => (
              <li key={session.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{describeDevice(session.userAgent)}</p>
                  <p className="text-xs text-ink-muted">
                    {session.current
                      ? 'This device'
                      : `Last used ${formatRelative(session.lastUsedAt, me.timeZone)}`}
                  </p>
                </div>
                {!session.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => revoke.mutate(session.id, { onError: toastError })}
                  >
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button
        variant="secondary"
        className="mt-3"
        loading={logout.isPending}
        onClick={async () => {
          await logout.mutateAsync(true).catch(() => undefined);
          await navigate('/login', { replace: true });
        }}
      >
        Sign out on all devices
      </Button>
    </Card>
  );
}

/** A readable device name from the browser's user agent. */
const BROWSERS: [RegExp, string][] = [
  [/Edg\//, 'Edge'],
  [/Chrome\//, 'Chrome'],
  [/Firefox\//, 'Firefox'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
  [/Android/, 'Android'],
  [/iPhone|iPad/, 'iPhone or iPad'],
  [/Windows/, 'Windows'],
  [/Mac OS/, 'Mac'],
  [/Linux/, 'Linux'],
];

function describeDevice(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? 'Browser';
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? 'device';
  return `${browser} on ${system}`;
}
