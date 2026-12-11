import {
  type CompensationInput,
  type CompensationView,
  type CreatePersonInput,
  type PersonSummary,
  type PersonView,
  type UpdatePersonInput,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';
import { BOOT_KEY } from '@/lib/boot';

export function usePeopleList(status: 'active' | 'inactive' | 'all') {
  return useQuery({
    queryKey: ['people', status],
    queryFn: () => api.get<PersonSummary[]>(`/people${queryString({ status })}`),
  });
}

export function usePerson(id: string | null) {
  return useQuery({
    queryKey: ['person', id],
    queryFn: () => api.get<PersonView>(`/people/${id}`),
    enabled: Boolean(id),
  });
}

/** After any change to people, the directory, the person and the boot lookups refresh. */
function useInvalidatePeople() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['people'] }),
      queryClient.invalidateQueries({ queryKey: ['person'] }),
      queryClient.invalidateQueries({ queryKey: BOOT_KEY }),
    ]);
}

export function useCreatePerson() {
  const invalidate = useInvalidatePeople();
  return useMutation({
    mutationFn: (input: CreatePersonInput) => api.post<PersonView>('/people', input),
    onSuccess: invalidate,
  });
}

export function useUpdatePerson(id: string) {
  const invalidate = useInvalidatePeople();
  return useMutation({
    mutationFn: (input: UpdatePersonInput) => api.patch<PersonView>(`/people/${id}`, input),
    onSuccess: invalidate,
  });
}

export function useSetActive(id: string) {
  const invalidate = useInvalidatePeople();
  return useMutation({
    mutationFn: (active: boolean) =>
      api.post<PersonView>(`/people/${id}/${active ? 'reactivate' : 'deactivate'}`),
    onSuccess: invalidate,
  });
}

export function useSetTemporaryPassword(id: string) {
  return useMutation({
    mutationFn: (temporaryPassword: string) =>
      api.post<void>(`/people/${id}/temporary-password`, { temporaryPassword }),
  });
}

export function useCompensation(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ['compensation', id],
    queryFn: () => api.get<CompensationView>(`/people/${id}/compensation`),
    enabled,
  });
}

export function useSaveCompensation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CompensationInput) => api.put<CompensationView>(`/people/${id}/compensation`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['compensation', id] }),
  });
}
