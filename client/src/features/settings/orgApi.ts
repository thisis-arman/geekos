import {
  type DepartmentInput,
  type DepartmentView,
  type HolidayInput,
  type HolidayView,
  type SettingsView,
  type SiteHealth,
  type SiteInput,
  type SiteView,
  type UpdateSettingsInput,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';
import { BOOT_KEY } from '@/lib/boot';

/** Departments, sites and settings live in the boot data, so every change refreshes it. */
function useRefreshBoot() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: BOOT_KEY });
}

export function useUpdateSettings() {
  const refresh = useRefreshBoot();
  return useMutation({
    mutationFn: (input: UpdateSettingsInput) => api.patch<SettingsView>('/settings', input),
    onSuccess: refresh,
  });
}

export function useSaveDepartment(id: string | null) {
  const refresh = useRefreshBoot();
  return useMutation({
    mutationFn: (input: DepartmentInput) =>
      id
        ? api.patch<DepartmentView>(`/departments/${id}`, input)
        : api.post<DepartmentView>('/departments', input),
    onSuccess: refresh,
  });
}

export function useArchiveDepartment() {
  const refresh = useRefreshBoot();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      api.post<DepartmentView>(`/departments/${id}/${archived ? 'archive' : 'restore'}`),
    onSuccess: refresh,
  });
}

export function useSaveSite(id: string | null) {
  const refresh = useRefreshBoot();
  return useMutation({
    mutationFn: (input: SiteInput) =>
      id ? api.patch<SiteView>(`/sites/${id}`, input) : api.post<SiteView>('/sites', input),
    onSuccess: refresh,
  });
}

export function useSetSiteHealth() {
  const refresh = useRefreshBoot();
  return useMutation({
    mutationFn: ({ id, health }: { id: string; health: SiteHealth }) =>
      api.put<SiteView>(`/sites/${id}/health`, { health }),
    onSuccess: refresh,
  });
}

export function useHolidays(range: { from: string; to: string }) {
  return useQuery({
    queryKey: ['holidays', range],
    queryFn: () => api.get<HolidayView[]>(`/holidays${queryString(range)}`),
  });
}

export function useAddHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: HolidayInput) => api.post<HolidayView>('/holidays', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['holidays'] }),
  });
}

export function useDeleteHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/holidays/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['holidays'] }),
  });
}
