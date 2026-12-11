import { type NotificationPage, type SearchHit } from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';

const KEY = ['notifications'] as const;

/** The bell polls every minute; push (checkpoint 14) makes it instant. */
export function useNotifications() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api.get<NotificationPage>('/notifications'),
    refetchInterval: 60_000,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api.post<void>('/notifications/read', ids ? { ids } : {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSearch(q: string) {
  const text = q.trim();
  return useQuery({
    queryKey: ['search', text],
    queryFn: () => api.get<SearchHit[]>(`/search${queryString({ q: text })}`),
    enabled: text.length >= 2,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}
