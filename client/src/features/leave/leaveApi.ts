import { type LeaveBalance, type LeaveView, type RequestLeaveInput } from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';

const KEY = ['leave'] as const;

export function useLeaveList(range: { from?: string; to?: string; userId?: string; status?: string }) {
  return useQuery({
    queryKey: [...KEY, 'list', range],
    queryFn: () => api.get<LeaveView[]>(`/leave${queryString(range)}`),
  });
}

export function useLeaveBalance(userId?: string) {
  return useQuery({
    queryKey: [...KEY, 'balance', userId ?? 'me'],
    queryFn: () => api.get<LeaveBalance>(`/leave/balance${queryString({ userId })}`),
  });
}

/** Any leave change also refreshes the review inbox, attendance and check-ins. */
function useLeaveWrite<T, R>(write: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await Promise.all(
        [KEY, ['tasks', 'review'], ['attendance'], ['checkins']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export const useRequestLeave = () =>
  useLeaveWrite((input: RequestLeaveInput) => api.post<LeaveView>('/leave', input));
export const useDecideLeave = () =>
  useLeaveWrite(({ id, decision, note }: { id: string; decision: 'approve' | 'decline'; note?: string }) =>
    api.post<LeaveView>(`/leave/${id}/decision`, { decision, note }),
  );
export const useCancelLeave = () => useLeaveWrite((id: string) => api.delete<void>(`/leave/${id}`));
