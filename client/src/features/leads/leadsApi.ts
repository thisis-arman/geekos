import {
  type LeadFilter,
  type LeadInput,
  type LeadMonthView,
  type LeadView,
  type PipelineView,
  type UpdateLeadInput,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface LeadQuery {
  departmentId: string;
  filter: LeadFilter;
  q?: string;
}

export function leadParams(query: LeadQuery): string {
  const params = new URLSearchParams({ departmentId: query.departmentId, filter: query.filter });
  if (query.q) params.set('q', query.q);
  return params.toString();
}

export const usePipeline = (departmentId: string) =>
  useQuery({
    queryKey: ['leads', 'pipeline', departmentId],
    queryFn: () => api.get<PipelineView>(`/lead-pipelines/${departmentId}`),
    enabled: Boolean(departmentId),
  });
export const useLeads = (query: LeadQuery) =>
  useQuery({
    queryKey: ['leads', 'list', query],
    queryFn: () => api.get<LeadView[]>(`/leads?${leadParams(query)}`),
    enabled: Boolean(query.departmentId),
  });
export const useLeadMonth = (departmentId: string) =>
  useQuery({
    queryKey: ['leads', 'month', departmentId],
    queryFn: () => api.get<LeadMonthView>(`/leads/month?departmentId=${departmentId}`),
    enabled: Boolean(departmentId),
  });

function useLeadsWrite<T, R>(write: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['leads'] }),
  });
}

export const useCreateLead = () => useLeadsWrite((input: LeadInput) => api.post<LeadView>('/leads', input));
export const useUpdateLead = () =>
  useLeadsWrite(({ id, input }: { id: string; input: UpdateLeadInput }) =>
    api.patch<LeadView>(`/leads/${id}`, input),
  );
export const useDeleteLead = () => useLeadsWrite((id: string) => api.delete<void>(`/leads/${id}`));
export const useSavePipeline = (departmentId: string) =>
  useLeadsWrite((stages: PipelineView['stages']) =>
    api.put<PipelineView>(`/lead-pipelines/${departmentId}`, { stages }),
  );
