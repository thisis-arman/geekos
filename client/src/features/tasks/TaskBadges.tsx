import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS, type TaskPriority, type TaskStatus } from '@geekos/shared';
import { Badge } from '@/components/ui/Feedback';

const STATUS_TONES = { todo: 'neutral', in_progress: 'accent', in_review: 'warn', done: 'good' } as const;
const PRIORITY_TONES = { urgent: 'bad', high: 'warn', normal: 'neutral', low: 'neutral' } as const;

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{TASK_STATUS_LABELS[status]}</Badge>;
}

/** Normal priority is the default, so it is not shown. */
export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === 'normal') return null;
  return <Badge tone={PRIORITY_TONES[priority]}>{TASK_PRIORITY_LABELS[priority]}</Badge>;
}
