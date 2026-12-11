import { type DayView } from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';

export function useDay(day: string | undefined) {
  return useQuery({
    queryKey: ['day', day ?? 'today'],
    queryFn: () => api.get<DayView>(`/day${queryString({ day })}`),
  });
}

export function useSaveDayOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { day: string; taskIds: string[] }) => api.put<void>('/day/order', input),
    onMutate: (input) => {
      // Show the new order at once; the server copy arrives on the next refresh.
      for (const key of [
        ['day', input.day],
        ['day', 'today'],
      ]) {
        queryClient.setQueryData<DayView>(key, (view) =>
          view && view.day === input.day ? { ...view, order: input.taskIds } : view,
        );
      }
    },
  });
}
