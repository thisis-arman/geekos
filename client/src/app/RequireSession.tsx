import { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { ErrorState, LoadingRows } from '@/components/ui/Feedback';
import { ApiError, onSignedOut } from '@/lib/api';
import { useBootQuery } from '@/lib/boot';
import { CommandBar } from '@/features/notifications/CommandBar';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { TimerSidebarCard, TimerTopBarChip } from '@/features/time/RunningTimer';
import { TimerLockScreen } from '@/features/time/TimerLockScreen';
import { AppShell } from './AppShell';

/**
 * The gate in front of every signed-in screen: loads the boot data, sends signed-out people
 * to the sign-in page and people with unfinished setup to /setup.
 */
export function RequireSession() {
  const boot = useBootQuery();
  const location = useLocation();
  const navigate = useNavigate();

  // Any 401 later on (session ended elsewhere) also leads back to sign-in.
  useEffect(
    () =>
      onSignedOut(() => {
        void navigate(`/login?next=${encodeURIComponent(window.location.pathname)}`, { replace: true });
      }),
    [navigate],
  );

  if (boot.isPending) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <LoadingRows rows={4} />
      </div>
    );
  }
  if (boot.isError) {
    const error = boot.error;
    if (error instanceof ApiError && error.status === 401) {
      return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
    }
    if (
      error instanceof ApiError &&
      (error.code === 'PASSWORD_CHANGE_REQUIRED' || error.code === 'MFA_REQUIRED')
    ) {
      return <Navigate to="/setup" replace />;
    }
    return (
      <div className="mx-auto max-w-lg p-8">
        <ErrorState error={error} onRetry={() => void boot.refetch()} />
      </div>
    );
  }
  return (
    <AppShell
      sidebarExtra={<TimerSidebarCard />}
      topBarExtra={
        <>
          <span className="lg:hidden">
            <TimerTopBarChip />
          </span>
          <TimerLockScreen />
          <CommandBar />
          <NotificationBell />
        </>
      }
    />
  );
}
