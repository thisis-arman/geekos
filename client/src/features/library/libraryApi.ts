import {
  type NoteInput,
  type NoteView,
  type SopInput,
  type SopSummary,
  type SopVersionView,
  type SopView,
  type TaskSummary,
  type TemplateInput,
  type TemplateView,
  type UseSopInput,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const useSops = () =>
  useQuery({ queryKey: ['library', 'sops'], queryFn: () => api.get<SopSummary[]>('/sops') });
export const useSop = (id: string) =>
  useQuery({ queryKey: ['library', 'sops', id], queryFn: () => api.get<SopView>(`/sops/${id}`) });
export const useSopVersion = (id: string, version: number | null) =>
  useQuery({
    queryKey: ['library', 'sops', id, 'v', version],
    queryFn: () => api.get<SopVersionView>(`/sops/${id}/versions/${version ?? 0}`),
    enabled: version !== null,
  });
export const useTemplates = () =>
  useQuery({ queryKey: ['library', 'templates'], queryFn: () => api.get<TemplateView[]>('/templates') });
export const useNotes = (filter: string) =>
  useQuery({
    queryKey: ['library', 'notes', filter],
    queryFn: () => api.get<NoteView[]>(`/notes?filter=${filter}`),
  });

/** Library writes refresh the library; ones that make tasks refresh tasks too. */
function useLibraryWrite<T, R>(write: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['library'] });
      await queryClient.invalidateQueries({ queryKey: ['tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['day'] });
    },
  });
}

export const useSaveSop = (id: string | null) =>
  useLibraryWrite((input: SopInput) =>
    id ? api.put<SopView>(`/sops/${id}`, input) : api.post<SopView>('/sops', input),
  );
export const useDeleteSop = () => useLibraryWrite((id: string) => api.delete<void>(`/sops/${id}`));
export const useUseSop = () =>
  useLibraryWrite(({ id, ...input }: UseSopInput & { id: string }) =>
    api.post<TaskSummary>(`/sops/${id}/use`, input),
  );
export const useSaveTemplate = (id: string | null) =>
  useLibraryWrite((input: TemplateInput) =>
    id ? api.put<TemplateView>(`/templates/${id}`, input) : api.post<TemplateView>('/templates', input),
  );
export const useDeleteTemplate = () => useLibraryWrite((id: string) => api.delete<void>(`/templates/${id}`));
export const useCreateNow = () =>
  useLibraryWrite((id: string) => api.post<TaskSummary>(`/templates/${id}/create-now`));
export const useSaveNote = (id: string | null) =>
  useLibraryWrite((input: NoteInput) =>
    id ? api.put<NoteView>(`/notes/${id}`, input) : api.post<NoteView>('/notes', input),
  );
export const useDeleteNote = () => useLibraryWrite((id: string) => api.delete<void>(`/notes/${id}`));
export const useNoteToTasks = () =>
  useLibraryWrite(
    ({ id, ...input }: { id: string; lines: string[]; departmentId: string; ownerId: string }) =>
      api.post<{ created: number }>(`/notes/${id}/tasks`, input),
  );
