/**
 * Tasks: create, read, change, review actions, subtasks, archive and delete (TASK-01–15).
 * Every change writes an activity row, so a task's history (TASK-10) is just a query.
 */
import {
  addDays,
  nextStatus,
  toLocalDay,
  type BulkTaskInput,
  type CreateTaskInput,
  type ListTasksQuery,
  type NewSubtaskInput,
  type TaskAction,
  type UpdateSubtaskInput,
  type UpdateTaskInput,
} from '@geekos/shared';
import { type ClientSession, type QueryFilter, Types } from 'mongoose';
import { AppError, errors } from '../../lib/errors';
import { oid, oidOrNull, sameId } from '../../lib/ids';
import { emit } from '../../lib/events';
import { withTransaction } from '../../lib/transaction';
import { type Actor } from '../../types/actor';
import { Activity, type ActivityDoc } from '../activity/activity.model';
import { diff, recordActivity } from '../activity/activity.service';
import { Department } from '../org/department.model';
import { Site } from '../org/site.model';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User } from '../people/user.model';
import { nextSequence } from '../platform/counter.model';
import { addSystemComment } from './comments.service';
import { hasOpenRequiredSubtasks, LIVE, Task, type TaskDoc } from './task.model';
import {
  accessView,
  canApproveTask,
  canArchiveTask,
  canCreateTask,
  canDeleteTask,
  canEditTask,
  canSeeTask,
} from './tasks.policy';

/** Hooks other modules use to react to task changes (e.g. timers stop when a task is done). */
type TaskListener = (task: TaskDoc, actor: Actor) => Promise<void>;
const doneListeners: TaskListener[] = [];
export function onTaskClosed(listener: TaskListener): void {
  doneListeners.push(listener);
}

/** Minutes logged on a task; the time module (checkpoint 5) plugs in here. */
let loggedMinutesFor: (taskId: Types.ObjectId) => Promise<number> = async () => 0;
export function setLoggedMinutesSource(source: typeof loggedMinutesFor): void {
  loggedMinutesFor = source;
}
export function loggedMinutes(taskId: Types.ObjectId): Promise<number> {
  return loggedMinutesFor(taskId);
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** Loads a task the actor may see. Anything else is "not found" (no hint that it exists). */
export async function getVisibleTask(actor: Actor, id: string): Promise<TaskDoc> {
  const task = Types.ObjectId.isValid(id) ? await Task.findOne({ _id: id, ...LIVE }).lean() : null;
  if (!task || !canSeeTask(actor, accessView(task))) throw errors.notFound('This task');
  return task;
}

export async function getTaskDetails(actor: Actor, id: string) {
  const task = await getVisibleTask(actor, id);
  const [minutes, blockedBy] = await Promise.all([
    loggedMinutesFor(task._id),
    task.blockedByTaskId
      ? Task.findOne({ _id: task.blockedByTaskId, ...LIVE }, { code: 1, title: 1, status: 1 }).lean()
      : null,
  ]);
  return { task, loggedMinutes: minutes, blockedBy };
}

/** The database filter that limits a list to what the actor may see. */
export function visibilityFilter(actor: Actor): QueryFilter<TaskDoc> {
  if (isOwnerOrAdmin(actor)) return {};
  const involved: QueryFilter<TaskDoc>[] = [
    { ownerId: actor._id },
    { createdById: actor._id },
    { reviewerId: actor._id },
    { 'subtasks.ownerId': actor._id },
  ];
  if (actor.role === 'lead' && actor.departmentId) involved.push({ departmentId: oid(actor.departmentId) });
  return { $or: involved };
}

export async function listTasks(
  actor: Actor,
  query: ListTasksQuery,
): Promise<{ items: TaskDoc[]; nextCursor: string | null }> {
  const and: QueryFilter<TaskDoc>[] = [
    LIVE,
    visibilityFilter(actor),
    { archivedAt: query.archived ? { $ne: null } : null },
  ];
  if (query.scope === 'mine')
    and.push({ $or: [{ ownerId: actor._id }, { reviewerId: actor._id }, { 'subtasks.ownerId': actor._id }] });
  if (query.departmentId) and.push({ departmentId: oid(query.departmentId) });
  if (query.siteId) and.push({ siteId: oid(query.siteId) });
  if (query.ownerId) and.push({ ownerId: oid(query.ownerId) });
  if (query.reviewerId) and.push({ reviewerId: oid(query.reviewerId) });
  if (query.status?.length) and.push({ status: { $in: query.status } });
  if (query.dueFrom || query.dueTo)
    and.push({
      dueDay: {
        ...(query.dueFrom ? { $gte: query.dueFrom } : {}),
        ...(query.dueTo ? { $lte: query.dueTo } : {}),
      },
    });
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    and.push({
      $or: [
        { title: { $regex: escaped, $options: 'i' } },
        { code: { $regex: `^${escaped}`, $options: 'i' } },
      ],
    });
  }
  if (query.cursor && Types.ObjectId.isValid(query.cursor)) and.push({ _id: { $lt: oid(query.cursor) } });

  const items = await Task.find({ $and: and })
    .sort({ _id: -1 })
    .limit(query.limit + 1)
    .lean();
  const hasMore = items.length > query.limit;
  const page = hasMore ? items.slice(0, query.limit) : items;
  return { items: page, nextCursor: hasMore ? (page.at(-1)?._id.toString() ?? null) : null };
}

export async function taskHistory(actor: Actor, id: string): Promise<ActivityDoc[]> {
  const task = await getVisibleTask(actor, id);
  return Activity.find({ entityType: 'task', entityId: task._id }).sort({ createdAt: 1 }).limit(500).lean();
}

// ── Checks shared by create and update ──────────────────────────────────────

async function assertActivePerson(id: string | null | undefined, field: string): Promise<void> {
  if (id && !(await User.exists({ _id: id, status: 'active' })))
    throw new AppError(400, 'VALIDATION_FAILED', 'Choose an active person.', { field });
}

async function checkReferences(
  input: {
    departmentId?: string;
    siteId?: string | null;
    ownerId?: string;
    reviewerId?: string | null;
    blockedByTaskId?: string | null;
  },
  departmentId: string,
  selfId?: Types.ObjectId,
) {
  if (input.departmentId) {
    const department = await Department.findById(input.departmentId).lean();
    if (!department || department.archivedAt)
      throw new AppError(400, 'VALIDATION_FAILED', 'Choose an active department.', { field: 'departmentId' });
  }
  if (input.siteId && !(await Site.exists({ _id: input.siteId, departmentId: oid(departmentId) }))) {
    throw new AppError(400, 'VALIDATION_FAILED', 'This site belongs to another department.', {
      field: 'siteId',
    });
  }
  await assertActivePerson(input.ownerId, 'ownerId');
  await assertActivePerson(input.reviewerId, 'reviewerId');
  if (input.blockedByTaskId) {
    if (selfId && sameId(selfId, input.blockedByTaskId))
      throw new AppError(400, 'VALIDATION_FAILED', 'A task cannot block itself.', {
        field: 'blockedByTaskId',
      });
    if (!(await Task.exists({ _id: input.blockedByTaskId, ...LIVE })))
      throw new AppError(400, 'VALIDATION_FAILED', 'That task does not exist.', { field: 'blockedByTaskId' });
  }
}

// ── Create and update ───────────────────────────────────────────────────────

export async function createTask(
  actor: Actor,
  input: CreateTaskInput & { templateId?: Types.ObjectId; templateRunDay?: string },
  session?: ClientSession,
): Promise<TaskDoc> {
  if (!canCreateTask(actor, input))
    throw errors.forbidden('You can create tasks for yourself, or for your department if you lead it.');
  await checkReferences(input, input.departmentId);
  const department = await Department.findById(input.departmentId, { code: 1 }).lean();
  if (!department) throw errors.notFound('This department');

  const create = async (txn: ClientSession) => {
    const seq = await nextSequence(`task:${department.code}`, txn);
    const [task] = await Task.create(
      [
        {
          code: `${department.code}-${seq}`,
          departmentId: oid(input.departmentId),
          siteId: oidOrNull(input.siteId),
          title: input.title,
          description: input.description ?? null,
          priority: input.priority ?? 'normal',
          ownerId: oid(input.ownerId),
          reviewerId: oidOrNull(input.reviewerId),
          createdById: actor._id,
          startDay: input.startDay ?? null,
          dueDay: input.dueDay ?? null,
          firstDueDay: input.dueDay ?? null,
          estimateMinutes: input.estimateMinutes ?? null,
          links: input.links ?? [],
          blockedByTaskId: oidOrNull(input.blockedByTaskId),
          sopId: oidOrNull(input.sopId),
          templateId: input.templateId ?? null,
          templateRunDay: input.templateRunDay ?? null,
          subtasks: (input.subtasks ?? []).map((subtask, order) => ({
            title: subtask.title,
            ownerId: oidOrNull(subtask.ownerId),
            estimateMinutes: subtask.estimateMinutes ?? null,
            required: subtask.required ?? false,
            order,
          })),
        },
      ],
      { session: txn },
    );
    if (!task) throw new Error('Task was not created');
    await recordActivity(
      {
        actorId: actor._id,
        action: 'task.created',
        entityType: 'task',
        entityId: task._id,
        departmentId: task.departmentId,
        summary: `${actor.name} created ${task.code}`,
      },
      txn,
    );
    return task.toObject();
  };
  const task = await (session ? create(session) : withTransaction(create));
  if (!sameId(task.ownerId, actor._id))
    await emit('task.assigned', {
      taskId: task._id,
      code: task.code,
      title: task.title,
      ownerId: task.ownerId,
      actorId: actor._id,
      actorName: actor.name,
    });
  return task;
}

const AUDITED_FIELDS = [
  'title',
  'description',
  'departmentId',
  'siteId',
  'ownerId',
  'reviewerId',
  'priority',
  'estimateMinutes',
  'startDay',
  'dueDay',
  'links',
  'blockedByTaskId',
] as const;

export async function updateTask(actor: Actor, id: string, input: UpdateTaskInput): Promise<TaskDoc> {
  const task = await getVisibleTask(actor, id);
  if (task.archivedAt) throw errors.conflict('Restore the task before changing it.');
  if (!canEditTask(actor, accessView(task))) throw errors.forbidden();
  const departmentId = input.departmentId ?? task.departmentId.toString();
  if (
    (input.departmentId || input.ownerId) &&
    !canCreateTask(actor, { departmentId, ownerId: input.ownerId ?? task.ownerId.toString() })
  ) {
    throw errors.forbidden('You cannot give this task to that person or department.');
  }
  // A site must belong to the task's department; moving departments clears a site that does not.
  let siteId = input.siteId;
  if (siteId === undefined && input.departmentId) siteId = null;
  await checkReferences({ ...input, siteId }, departmentId, task._id);
  const startDay = input.startDay !== undefined ? input.startDay : task.startDay;
  const dueDay = input.dueDay !== undefined ? input.dueDay : task.dueDay;
  if (startDay && dueDay && startDay > dueDay)
    throw new AppError(400, 'VALIDATION_FAILED', 'Due date is before the start date.', { field: 'dueDay' });

  const changes: Record<string, unknown> = { ...input };
  for (const key of ['departmentId', 'ownerId'] as const) if (input[key]) changes[key] = oid(input[key]);
  for (const key of ['reviewerId', 'blockedByTaskId'] as const)
    if (input[key] !== undefined) changes[key] = oidOrNull(input[key]);
  if (siteId !== undefined) changes.siteId = oidOrNull(siteId);
  // TASK-07: the first due date is kept, so a later due date counts as "moved".
  if (input.dueDay && !task.firstDueDay) changes.firstDueDay = input.dueDay;

  const updated = await Task.findOneAndUpdate(
    { _id: task._id, ...LIVE },
    { $set: changes },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This task');
  const before = Object.fromEntries(AUDITED_FIELDS.map((key) => [key, task[key]?.toString?.() ?? task[key]]));
  const after = Object.fromEntries(
    AUDITED_FIELDS.filter((key) => key in input).map((key) => [
      key,
      updated[key]?.toString?.() ?? updated[key],
    ]),
  );
  const changed = diff(before, after);
  if (input.ownerId && !sameId(input.ownerId, task.ownerId) && !sameId(input.ownerId, actor._id)) {
    await emit('task.assigned', {
      taskId: task._id,
      code: updated.code,
      title: updated.title,
      ownerId: updated.ownerId,
      actorId: actor._id,
      actorName: actor.name,
    });
  }
  if (Object.keys(changed.after).length > 0) {
    await recordActivity({
      actorId: actor._id,
      action: 'task.updated',
      entityType: 'task',
      entityId: task._id,
      departmentId: updated.departmentId,
      summary: `${actor.name} changed ${Object.keys(changed.after).join(', ')}`,
      ...changed,
    });
  }
  return updated;
}

/** TASK-08: due tomorrow, in the owner's own time zone. */
export async function moveToTomorrow(actor: Actor, id: string): Promise<TaskDoc> {
  const task = await getVisibleTask(actor, id);
  const owner = await User.findById(task.ownerId, { timeZone: 1 }).lean();
  const tomorrow = addDays(toLocalDay(new Date(), owner?.timeZone ?? actor.timeZone), 1);
  return updateTask(actor, id, { dueDay: tomorrow });
}

// ── Status changes (TASK-03, TASK-04, TASK-06) ──────────────────────────────

export async function applyAction(
  actor: Actor,
  id: string,
  action: TaskAction,
  note?: string,
): Promise<TaskDoc> {
  const task = await getVisibleTask(actor, id);
  if (task.archivedAt) throw errors.conflict('Restore the task before changing it.');
  const access = accessView(task);
  if (!canEditTask(actor, access)) throw errors.forbidden();
  if (action === 'send_back' && !note)
    throw new AppError(400, 'VALIDATION_FAILED', 'Say what needs to change.', { field: 'note' });

  const result = nextStatus(action, {
    status: task.status,
    hasReviewer: task.reviewerId != null,
    actorCanApprove: canApproveTask(actor, access),
    hasOpenRequiredSubtasks: hasOpenRequiredSubtasks(task),
  });
  if (!result.ok) {
    if (result.reason === 'required_subtasks_open')
      throw new AppError(409, 'REQUIRED_SUBTASKS_OPEN', 'Finish the required subtasks first.');
    throw new AppError(
      409,
      'TASK_TRANSITION_NOT_ALLOWED',
      'This step is not possible for this task right now.',
    );
  }

  const updated = await Task.findOneAndUpdate(
    { _id: task._id, status: task.status, ...LIVE }, // only if nobody changed it meanwhile
    {
      $set: {
        status: result.to,
        doneAt: result.to === 'done' ? new Date() : null,
        ...(result.to === 'in_review' ? { reviewRequestedAt: new Date() } : {}),
      },
    },
    { new: true },
  ).lean();
  if (!updated) throw errors.conflict('Someone else just changed this task. Reload and try again.');
  await recordActivity({
    actorId: actor._id,
    action: `task.${action}`,
    entityType: 'task',
    entityId: task._id,
    departmentId: task.departmentId,
    summary: `${actor.name}: ${task.code} ${task.status.replace('_', ' ')} → ${result.to.replace('_', ' ')}`,
    before: { status: task.status },
    after: { status: result.to, ...(note ? { note } : {}) },
  });
  if (result.to === 'done' || result.to === 'in_review') {
    for (const listener of doneListeners) await listener(updated, actor);
  }
  await announceAction(actor, updated, action, result.to, note);
  return updated;
}

/** REV-02/03: a send-back note becomes a comment; owners and reviewers hear about decisions. */
async function announceAction(
  actor: Actor,
  task: TaskDoc,
  action: TaskAction,
  to: string,
  note: string | undefined,
): Promise<void> {
  const base = {
    taskId: task._id,
    code: task.code,
    title: task.title,
    actorId: actor._id,
    actorName: actor.name,
  };
  if (action === 'send_back' && note) await addSystemComment(task._id, actor._id, `Sent back: ${note}`);
  if (to === 'in_review')
    await emit('task.review_requested', {
      ...base,
      reviewerId: task.reviewerId,
      departmentId: task.departmentId,
    });
  if ((action === 'approve' || action === 'send_back') && !sameId(task.ownerId, actor._id)) {
    await emit('task.reviewed', {
      ...base,
      ownerId: task.ownerId,
      decision: action === 'approve' ? 'approved' : 'sent_back',
      ...(note ? { note } : {}),
    });
  }
}

// ── Subtasks (TASK-05, TASK-06) ─────────────────────────────────────────────

async function editableTask(actor: Actor, id: string): Promise<TaskDoc> {
  const task = await getVisibleTask(actor, id);
  if (task.archivedAt) throw errors.conflict('Restore the task before changing it.');
  if (!canEditTask(actor, accessView(task))) throw errors.forbidden();
  return task;
}

export async function addSubtask(actor: Actor, id: string, input: NewSubtaskInput): Promise<TaskDoc> {
  const task = await editableTask(actor, id);
  await assertActivePerson(input.ownerId, 'ownerId');
  const order = Math.max(-1, ...task.subtasks.map((subtask) => subtask.order)) + 1;
  const subtask = {
    _id: new Types.ObjectId(),
    title: input.title,
    ownerId: oidOrNull(input.ownerId),
    estimateMinutes: input.estimateMinutes ?? null,
    required: input.required ?? false,
    order,
    doneAt: null,
    doneById: null,
  };
  const updated = await Task.findByIdAndUpdate(
    task._id,
    { $push: { subtasks: subtask } },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This task');
  await recordActivity({
    actorId: actor._id,
    action: 'subtask.added',
    entityType: 'task',
    entityId: task._id,
    departmentId: task.departmentId,
    summary: `${actor.name} added subtask "${input.title}"`,
  });
  return updated;
}

export async function updateSubtask(
  actor: Actor,
  id: string,
  subtaskId: string,
  input: UpdateSubtaskInput,
): Promise<TaskDoc> {
  const task = await editableTask(actor, id);
  const subtask = task.subtasks.find((item) => sameId(item._id, subtaskId));
  if (!subtask) throw errors.notFound('This subtask');
  await assertActivePerson(input.ownerId, 'ownerId');
  const set: Record<string, unknown> = {};
  if (input.title !== undefined) set['subtasks.$.title'] = input.title;
  if (input.ownerId !== undefined) set['subtasks.$.ownerId'] = oidOrNull(input.ownerId);
  if (input.estimateMinutes !== undefined) set['subtasks.$.estimateMinutes'] = input.estimateMinutes;
  if (input.required !== undefined) set['subtasks.$.required'] = input.required;
  if (input.order !== undefined) set['subtasks.$.order'] = input.order;
  if (input.done !== undefined) {
    set['subtasks.$.doneAt'] = input.done ? new Date() : null;
    set['subtasks.$.doneById'] = input.done ? actor._id : null;
  }
  const updated = await Task.findOneAndUpdate(
    { _id: task._id, 'subtasks._id': subtask._id },
    { $set: set },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This subtask');
  const verb = { true: 'finished', false: 'reopened', undefined: 'changed' }[
    String(input.done) as 'true' | 'false' | 'undefined'
  ];
  await recordActivity({
    actorId: actor._id,
    action: 'subtask.updated',
    entityType: 'task',
    entityId: task._id,
    departmentId: task.departmentId,
    summary: `${actor.name} ${verb} subtask "${subtask.title}"`,
  });
  return updated;
}

export async function removeSubtask(actor: Actor, id: string, subtaskId: string): Promise<TaskDoc> {
  const task = await editableTask(actor, id);
  const subtask = task.subtasks.find((item) => sameId(item._id, subtaskId));
  if (!subtask) throw errors.notFound('This subtask');
  const updated = await Task.findByIdAndUpdate(
    task._id,
    { $pull: { subtasks: { _id: subtask._id } } },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This task');
  await recordActivity({
    actorId: actor._id,
    action: 'subtask.removed',
    entityType: 'task',
    entityId: task._id,
    departmentId: task.departmentId,
    summary: `${actor.name} removed subtask "${subtask.title}"`,
  });
  return updated;
}

// ── Archive and delete (TASK-11) ────────────────────────────────────────────

export async function setArchived(actor: Actor, id: string, archived: boolean): Promise<TaskDoc> {
  const task = await getVisibleTask(actor, id);
  if (!canArchiveTask(actor, accessView(task))) throw errors.forbidden();
  const updated = await Task.findByIdAndUpdate(
    task._id,
    { $set: { archivedAt: archived ? new Date() : null } },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This task');
  await recordActivity({
    actorId: actor._id,
    action: archived ? 'task.archived' : 'task.restored',
    entityType: 'task',
    entityId: task._id,
    departmentId: task.departmentId,
    summary: `${actor.name} ${archived ? 'archived' : 'restored'} ${task.code}`,
  });
  if (archived) for (const listener of doneListeners) await listener(updated, actor);
  return updated;
}

/** Hides the task everywhere; checkpoint 22 purges deleted rows after the retention period. */
export async function deleteTask(actor: Actor, id: string): Promise<void> {
  const task = await getVisibleTask(actor, id);
  if (!canDeleteTask(actor)) throw errors.forbidden('Only the Owner can delete tasks. Archive it instead.');
  await Task.updateOne({ _id: task._id }, { $set: { deletedAt: new Date() } });
  await recordActivity({
    actorId: actor._id,
    action: 'task.deleted',
    entityType: 'task',
    entityId: task._id,
    departmentId: task.departmentId,
    summary: `${actor.name} deleted ${task.code} "${task.title}"`,
  });
  for (const listener of doneListeners) await listener(task, actor);
}

// ── Bulk edit (TASK-14) ─────────────────────────────────────────────────────

export async function bulkUpdate(
  actor: Actor,
  input: BulkTaskInput,
): Promise<{ updated: string[]; failed: { id: string; message: string }[] }> {
  const updated: string[] = [];
  const failed: { id: string; message: string }[] = [];
  for (const id of input.taskIds) {
    try {
      const { action, ...fields } = input.set;
      if (Object.keys(fields).length > 0) await updateTask(actor, id, fields);
      if (action) await applyAction(actor, id, action);
      updated.push(id);
    } catch (error) {
      failed.push({ id, message: error instanceof AppError ? error.message : 'Could not be changed.' });
    }
  }
  return { updated, failed };
}
