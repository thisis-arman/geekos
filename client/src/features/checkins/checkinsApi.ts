import {
  type AttendanceView,
  type CheckinInput,
  type CheckinView,
  type FeedRow,
  type MyCheckinView,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';

export function useMyCheckin() {
  return useQuery({ queryKey: ['checkins', 'me'], queryFn: () => api.get<MyCheckinView>('/checkins/me') });
}

export function useSaveCheckin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CheckinInput) => api.put<CheckinView>('/checkins/me', input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['checkins'] });
      await queryClient.invalidateQueries({ queryKey: ['day'] });
    },
  });
}

export function useFeed(day: string | undefined, departmentId: string) {
  return useQuery({
    queryKey: ['checkins', 'feed', day ?? 'today', departmentId],
    queryFn: () =>
      api.get<FeedRow[]>(`/checkins/feed${queryString({ day, departmentId: departmentId || undefined })}`),
  });
}

export function useAttendance(weekStart: string | undefined, departmentId: string) {
  return useQuery({
    queryKey: ['attendance', weekStart ?? 'this', departmentId],
    queryFn: () =>
      api.get<AttendanceView>(
        `/attendance${queryString({ weekStart, departmentId: departmentId || undefined })}`,
      ),
  });
}
