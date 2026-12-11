import { type ReviewItem } from '@geekos/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Under the "tasks" key so approving or sending back refreshes the inbox and its badge. */
export function useReviewInbox() {
  return useQuery({
    queryKey: ['tasks', 'review'],
    queryFn: () => api.get<ReviewItem[]>('/review'),
    refetchInterval: 120_000,
  });
}
