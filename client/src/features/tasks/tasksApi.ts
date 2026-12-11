import {
  type ActivityView,
  type BulkResult,
  type BulkTaskInput,
  type CreateTaskInput,
  type NewSubtaskInput,
  type Page,
  type TaskAction,
  type TaskSummary,
  type TaskView,
  type UpdateSubtaskInput,
  type UpdateTaskInput,
} from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, queryString } from '@/lib/api';

export type TaskFilters = Record<string, string | number | boolean | undefined>;

export const taskKeys = {
  all: ['tasks'] as const,
  list: (filters: TaskFilters) => ['tasks', 'list', filters] as const,
  detail: (id: string) => ['tasks', 'detail', id] as const,
  history: (id: string) => ['tasks', 'history', id] as const,
};

export function useTaskList(filters: TaskFilters) {
  return useQuery({
    queryKey: taskKeys.list(filters),
    queryFn: () => api.get<Page<TaskSummary>>(`/tasks${queryString(filters)}`),
  });
}

export function useTask(id: string) {
  return useQuery({ queryKey: taskKeys.detail(id), queryFn: () => api.get<TaskView>(`/tasks/${id}`) });
}

export function useTaskHistory(id: string, enabled: boolean) {
  return useQuery({
    queryKey: taskKeys.history(id),
    queryFn: () => api.get<ActivityView[]>(`/tasks/${id}/history`),
    enabled,
  });
}

/**
 * Every task write returns the whole task: put it in the cache, then refresh lists (which may
 * now include or drop it) and anything else that shows tasks (My Day, boards, timers).
 */
function useTaskWrite<TInput>(write: (input: TInput) => Promise<TaskView | undefined>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async (task) => {
      if (task) queryClient.setQueryData(taskKeys.detail(task.id), task);
      await queryClient.invalidateQueries({
        queryKey: taskKeys.all,
        predicate: (query) => query.queryKey[1] !== 'detail' || query.queryKey[2] !== task?.id,
      });
      await queryClient.invalidateQueries({ queryKey: ['day'] });
    },
  });
}

export const useCreateTask = () =>
  useTaskWrite((input: CreateTaskInput) => api.post<TaskView>('/tasks', input));
export const useUpdateTask = (id: string) =>
  useTaskWrite((input: UpdateTaskInput) => api.patch<TaskView>(`/tasks/${id}`, input));
export const useTaskAction = (id: string) =>
  useTaskWrite(({ action, note }: { action: TaskAction; note?: string }) =>
    api.post<TaskView>(`/tasks/${id}/actions`, { action, note }),
  );
/** Same as useTaskAction, for screens that act on many tasks (boards). */
export const useAnyTaskAction = () =>
  useTaskWrite(({ id, action, note }: { id: string; action: TaskAction; note?: string }) =>
    api.post<TaskView>(`/tasks/${id}/actions`, { action, note }),
  );
export const useMoveToTomorrow = (id: string) =>
  useTaskWrite(() => api.post<TaskView>(`/tasks/${id}/move-to-tomorrow`));
export const useArchiveTask = (id: string) =>
  useTaskWrite((archived: boolean) => api.post<TaskView>(`/tasks/${id}/${archived ? 'archive' : 'restore'}`));
export const useAddSubtask = (id: string) =>
  useTaskWrite((input: NewSubtaskInput) => api.post<TaskView>(`/tasks/${id}/subtasks`, input));
export const useUpdateSubtask = (id: string) =>
  useTaskWrite(({ subtaskId, ...input }: UpdateSubtaskInput & { subtaskId: string }) =>
    api.patch<TaskView>(`/tasks/${id}/subtasks/${subtaskId}`, input),
  );
export const useRemoveSubtask = (id: string) =>
  useTaskWrite((subtaskId: string) => api.delete<TaskView>(`/tasks/${id}/subtasks/${subtaskId}`));

export function useDeleteTask(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete<void>(`/tasks/${id}`, { confirm: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskKeys.all }),
  });
}

export function useBulkTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BulkTaskInput) => api.post<BulkResult>('/tasks/bulk', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskKeys.all }),
  });
}
