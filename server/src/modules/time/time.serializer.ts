/** Response shapes for timers and time entries. */
import { type TimeEntryView, type TimerView } from '@geekos/shared';
import { idString } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { type TaskDoc } from '../tasks';
import { canEditEntry, isLocked } from './time.policy';
import { type TimeEntryDoc } from './timeEntry.model';
import { type TimerDoc } from './timer.model';

type TaskInfo = Pick<TaskDoc, 'code' | 'title' | 'departmentId' | 'subtasks'>;

export function toTimerView(
  timer: TimerDoc,
  task: TaskInfo,
  limits: { autoStopAt: Date; idlePromptMinutes: number },
): TimerView {
  const subtask = timer.subtaskId
    ? task.subtasks.find((item) => item._id.equals(timer.subtaskId))
    : undefined;
  return {
    id: timer._id.toString(),
    taskId: timer.taskId.toString(),
    subtaskId: idString(timer.subtaskId),
    task: { code: task.code, title: task.title, departmentId: task.departmentId.toString() },
    subtaskTitle: subtask?.title ?? null,
    startedAt: timer.startedAt.toISOString(),
    lastActivityAt: timer.lastActivityAt.toISOString(),
    autoStopAt: limits.autoStopAt.toISOString(),
    idlePromptMinutes: limits.idlePromptMinutes,
  };
}

export function toTimeEntryView(
  entry: TimeEntryDoc,
  actor: Actor,
  task: Pick<TaskDoc, 'code' | 'title'> | null,
): TimeEntryView {
  return {
    id: entry._id.toString(),
    userId: entry.userId.toString(),
    taskId: entry.taskId.toString(),
    task: task ? { code: task.code, title: task.title } : null,
    subtaskId: idString(entry.subtaskId),
    departmentId: entry.departmentId.toString(),
    minutes: entry.minutes,
    source: entry.source,
    stopReason: entry.stopReason,
    startedAt: entry.startedAt?.toISOString() ?? null,
    endedAt: entry.endedAt?.toISOString() ?? null,
    localDay: entry.localDay,
    note: entry.note,
    locked: isLocked(entry),
    canEdit: canEditEntry(actor, entry),
    needsCheck: entry.needsCheck,
  };
}
