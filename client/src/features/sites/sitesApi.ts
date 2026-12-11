import {
  type CsLogInput,
  type CsLogView,
  type CsWeekView,
  type SitePageView,
  type SiteWeekInput,
  type SiteWeeksView,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const useSiteWeeks = (weekStartDay?: string) =>
  useQuery({
    queryKey: ['sites', 'weeks', weekStartDay ?? 'last'],
    queryFn: () =>
      api.get<SiteWeeksView>(`/site-numbers${weekStartDay ? `?weekStartDay=${weekStartDay}` : ''}`),
  });
export const useSitePage = (siteId: string) =>
  useQuery({
    queryKey: ['sites', 'page', siteId],
    queryFn: () => api.get<SitePageView>(`/site-numbers/${siteId}`),
  });
export const useCsWeek = (weekStartDay?: string) =>
  useQuery({
    queryKey: ['sites', 'cs-week', weekStartDay ?? 'this'],
    queryFn: () => api.get<CsWeekView>(`/cs-log/week${weekStartDay ? `?weekStartDay=${weekStartDay}` : ''}`),
  });
export const useMyCsLog = (day: string) =>
  useQuery({
    queryKey: ['sites', 'cs-me', day],
    queryFn: () => api.get<CsLogView | null>(`/cs-log/me?day=${day}`),
  });

export function useSaveSiteWeek() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ siteId, input }: { siteId: string; input: SiteWeekInput }) =>
      api.put<void>(`/site-numbers/${siteId}`, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sites'] }),
        queryClient.invalidateQueries({ queryKey: ['boot'] }),
      ]),
  });
}

export function useSaveCsLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CsLogInput) => api.put<CsLogView>('/cs-log/me', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sites'] }),
  });
}
