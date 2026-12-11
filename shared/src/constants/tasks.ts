/** Task status flow: todo → in_progress → in_review → done (see docs/03-data-flows.md). */
export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'Waiting for review',
  done: 'Done',
};

/** Ordered from most to least urgent; the order is used for sorting. */
export const TASK_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  normal: 'Normal',
  low: 'Low',
};

/** Department codes appear in task codes such as VG-12. */
export const DEPARTMENT_CODE_PATTERN = /^[A-Z]{2,4}$/;
