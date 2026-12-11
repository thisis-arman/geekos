import { useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate } from 'react-router';
import { LoadingRows } from '@/components/ui/Feedback';
import { AuthLayout } from './AuthLayout';
import { useMeQuery } from './authApi';
import { ChangePasswordForm } from './ChangePasswordForm';
import { MfaSetup } from './MfaSetup';

/** Shown after sign-in when the person still owes a new password (AUTH-05) or two-step sign-in (AUTH-07). */
export function SetupPage() {
  const me = useMeQuery();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const done = async () => {
    await queryClient.invalidateQueries();
    await navigate('/', { replace: true });
  };

  if (me.isPending)
    return (
      <AuthLayout title="One moment">
        <LoadingRows rows={2} />
      </AuthLayout>
    );
  if (me.isError) return <Navigate to="/login" replace />;

  if (me.data.mustChangePassword) {
    return (
      <AuthLayout
        title="Choose your own password"
        subtitle="You signed in with a temporary password. Pick a new one to continue."
      >
        <ChangePasswordForm submitLabel="Save and continue" onDone={() => void me.refetch()} />
      </AuthLayout>
    );
  }
  if (me.data.mustSetUpMfa) {
    return (
      <AuthLayout title="Protect the Owner account" subtitle="The Owner account needs two-step sign-in.">
        <MfaSetup onDone={() => void done()} />
      </AuthLayout>
    );
  }
  return <Navigate to="/" replace />;
}
