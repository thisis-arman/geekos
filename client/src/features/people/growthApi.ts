import {
  type OneOnOneInput,
  type OneOnOneView,
  type PersonProfile,
  type ScorecardInput,
  type ScorecardView,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const useProfile = (id: string) =>
  useQuery({
    queryKey: ['growth', 'profile', id],
    queryFn: () => api.get<PersonProfile>(`/people/${id}/profile`),
  });
export const useScorecard = (userId: string, period: string, enabled = true) =>
  useQuery({
    queryKey: ['growth', 'scorecard', userId, period],
    queryFn: () => api.get<ScorecardView>(`/scorecards/${userId}/${period}`),
    enabled,
  });
export const useOneOnOnes = (userId: string, enabled: boolean) =>
  useQuery({
    queryKey: ['growth', 'one-on-ones', userId],
    queryFn: () => api.get<OneOnOneView[]>(`/one-on-ones?userId=${userId}`),
    enabled,
  });

function useGrowthWrite<T, R>(write: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['growth'] }),
  });
}

export const useSaveScorecard = (userId: string, period: string) =>
  useGrowthWrite((input: ScorecardInput) => api.put<ScorecardView>(`/scorecards/${userId}/${period}`, input));
export const useCopyPrevious = (userId: string, period: string) =>
  useGrowthWrite(() => api.post<ScorecardView>(`/scorecards/${userId}/${period}/copy-previous`));
export const useSaveOneOnOne = (id: string | null) =>
  useGrowthWrite((input: OneOnOneInput) =>
    id ? api.put<OneOnOneView>(`/one-on-ones/${id}`, input) : api.post<OneOnOneView>('/one-on-ones', input),
  );
export const useDeleteOneOnOne = () => useGrowthWrite((id: string) => api.delete<void>(`/one-on-ones/${id}`));
export const useActionToTask = () =>
  useGrowthWrite(({ id, index }: { id: string; index: number }) =>
    api.post<OneOnOneView>(`/one-on-ones/${id}/actions/${index}/task`),
  );
