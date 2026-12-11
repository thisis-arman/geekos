import {
  type LoginInput,
  type LoginResult,
  type MeView,
  type MfaSetupView,
  type SessionView,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useMeQuery() {
  return useQuery({ queryKey: ['me'], queryFn: () => api.get<MeView>('/auth/me'), retry: false });
}

export function useLogin() {
  return useMutation({ mutationFn: (input: LoginInput) => api.post<LoginResult>('/auth/login', input) });
}

export function useLoginMfa() {
  return useMutation({ mutationFn: (code: string) => api.post<LoginResult>('/auth/login/mfa', { code }) });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (everywhere: boolean) => api.post<void>(everywhere ? '/auth/logout-all' : '/auth/logout'),
    onSettled: () => queryClient.clear(),
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api.post<void>('/auth/password', input),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useMfaSetup() {
  return useMutation({ mutationFn: () => api.post<MfaSetupView>('/auth/mfa/setup') });
}

export function useMfaConfirm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api.post<{ recoveryCodes: string[] }>('/auth/mfa/confirm', { code }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useMfaDisable() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => api.post<void>('/auth/mfa/disable', { password }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useSessions() {
  return useQuery({ queryKey: ['sessions'], queryFn: () => api.get<SessionView[]>('/auth/sessions') });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/auth/sessions/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });
}
