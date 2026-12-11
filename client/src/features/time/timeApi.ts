import {
  type LogTimeInput,
  type StopTimerResult,
  type TimeEntryView,
  type TimerView,
  type UpdateTimeEntryInput,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';

export const TIMER_KEY = ['timer'] as const;
export const ENTRIES_KEY = ['time-entries'] as const;

/** The running timer. Re-read on focus and every minute so other devices' changes show up. */
export function useTimer() {
  return useQuery({
    queryKey: TIMER_KEY,
    queryFn: () => api.get<TimerView | null>('/timer'),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/** After any timer or time change: the timer, entries, tasks (status, minutes) and My Day refresh. */
function useRefreshTime() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: TIMER_KEY }),
      queryClient.invalidateQueries({ queryKey: ENTRIES_KEY }),
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['day'] }),
    ]);
}

export function useStartTimer() {
  const queryClient = useQueryClient();
  const refresh = useRefreshTime();
  return useMutation({
    mutationFn: (input: { taskId: string; subtaskId?: string | null }) =>
      api.post<TimerView>('/timer/start', { ...input, requestId: crypto.randomUUID() }),
    onSuccess: async (timer) => {
      queryClient.setQueryData(TIMER_KEY, timer);
      await refresh();
    },
  });
}

export function useStopTimer() {
  const queryClient = useQueryClient();
  const refresh = useRefreshTime();
  return useMutation({
    mutationFn: (reason: 'manual' | 'idle' = 'manual') =>
      api.post<StopTimerResult>('/timer/stop', { reason }),
    onMutate: () => queryClient.setQueryData(TIMER_KEY, null), // stop on screen at once
    onSettled: refresh,
  });
}

export function useTimerActivity() {
  return useMutation({ mutationFn: () => api.post<void>('/timer/activity') });
}

export function useTimeEntries(
  range: { from: string; to: string; userId?: string; taskId?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: [...ENTRIES_KEY, range],
    queryFn: () => api.get<TimeEntryView[]>(`/time-entries${queryString(range)}`),
    enabled,
  });
}

export function useEntriesNeedingCheck() {
  return useQuery({
    queryKey: [...ENTRIES_KEY, 'needs-check'],
    queryFn: () => api.get<TimeEntryView[]>('/time-entries/needs-check'),
  });
}

export function useLogTime() {
  const refresh = useRefreshTime();
  return useMutation({
    mutationFn: (input: LogTimeInput) =>
      api.post<TimeEntryView>('/time-entries', { requestId: crypto.randomUUID(), ...input }),
    onSuccess: refresh,
  });
}

export function useUpdateEntry() {
  const refresh = useRefreshTime();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateTimeEntryInput & { id: string }) =>
      api.patch<TimeEntryView>(`/time-entries/${id}`, input),
    onSuccess: refresh,
  });
}

export function useDeleteEntry() {
  const refresh = useRefreshTime();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      api.delete<void>(`/time-entries/${id}`, reason ? { reason } : {}),
    onSuccess: refresh,
  });
}

export function useConfirmEntry() {
  const refresh = useRefreshTime();
  return useMutation({
    mutationFn: (id: string) => api.post<TimeEntryView>(`/time-entries/${id}/confirm`),
    onSuccess: refresh,
  });
}
