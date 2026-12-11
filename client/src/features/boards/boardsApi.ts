import { type BoardDepartmentCount, type BoardView } from '@geekos/shared';
import { useQuery } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';

export function useBoardCounts() {
  return useQuery({
    queryKey: ['tasks', 'board-counts'],
    queryFn: () => api.get<BoardDepartmentCount[]>('/boards'),
  });
}

/** Board data lives under the "tasks" key, so every task change refreshes it. */
export function useBoard(departmentId: string, from: string | undefined) {
  return useQuery({
    queryKey: ['tasks', 'board', departmentId, from ?? 'default'],
    queryFn: () => api.get<BoardView>(`/boards/${departmentId}${queryString({ from })}`),
    enabled: Boolean(departmentId),
  });
}
