/**
 * Timers and time entries (TIME-01–08, PLUS-04, defect A1). The rules live on the server:
 * one timer per person, server clock only, runs under a minute discarded, automatic stop at
 * the cap, at the end of the person's day, or after being idle.
 */
import {
  addDays,
  MIN_LOGGED_MINUTES,
  startOfLocalDay,
  toLocalDay,
  type ListTimeEntriesQuery,
  type LogTimeInput,
  type StartTimerInput,
  type TimerStopReason,
  type UpdateTimeEntryInput,
} from '@geekos/shared';
import { type ClientSession, Types } from 'mongoose';
import { AppError, errors } from '../../lib/errors';
import { emit } from '../../lib/events';
import { oid, oidOrNull, sameId } from '../../lib/ids';
import { logger } from '../../lib/logger';
import { withTransaction } from '../../lib/transaction';
import { type Actor } from '../../types/actor';
import { recordActivity } from '../activity/activity.service';
import { getSettings } from '../org/settings.service';
import { User } from '../people/user.model';
import { getVisibleTask, LIVE, Task, type TaskDoc } from '../tasks';
import { accessView, canEditTask } from '../tasks/tasks.policy';
import { canEditEntry, canSeeTimeOf, needsReason } from './time.policy';
import { TimeEntry, type TimeEntryDoc } from './timeEntry.model';
import { Timer, type TimerDoc } from './timer.model';

const MAX_RANGE_DAYS = 92;

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}

// ── Limits (TIME-04) ────────────────────────────────────────────────────────

interface StopPlan {
  at: Date;
  reason: TimerStopReason;
}

/** When a timer must stop on its own: the cap, or local midnight after it started. */
export function autoStopAt(
  timer: Pick<TimerDoc, 'startedAt'>,
  timeZone: string,
  capMinutes: number,
): StopPlan {
  const cap = new Date(timer.startedAt.getTime() + capMinutes * 60_000);
  const endOfDay = startOfLocalDay(addDays(toLocalDay(timer.startedAt, timeZone), 1), timeZone);
  return cap <= endOfDay ? { at: cap, reason: 'cap' } : { at: endOfDay, reason: 'end_of_day' };
}

/**
 * The stop the server should make now, or null while the timer may keep running. The server
 * enforces the cap and the end of the day; the idle stop comes from the open app, which asks
 * "Still working?" and stops the timer when nobody answers (see stopTimer).
 */
export function overdueStop(
  timer: Pick<TimerDoc, 'startedAt'>,
  timeZone: string,
  settings: { timerCapMinutes: number },
  now: Date,
): StopPlan | null {
  const limit = autoStopAt(timer, timeZone, settings.timerCapMinutes);
  return now >= limit.at ? limit : null;
}

// ── Stopping ────────────────────────────────────────────────────────────────

/**
 * Deletes the timer and writes its entry in the caller's transaction. Returns null when
 * the run was shorter than a minute (TIME-03) or the timer was already gone.
 */
async function closeTimer(
  timer: TimerDoc,
  endedAt: Date,
  reason: TimerStopReason,
  session: ClientSession,
): Promise<TimeEntryDoc | null> {
  const deleted = await Timer.deleteOne({ _id: timer._id }, { session });
  if (deleted.deletedCount === 0) return null; // someone else stopped it a moment ago
  const settings = await getSettings();
  const [user, task] = await Promise.all([
    User.findById(timer.userId, { timeZone: 1 }).session(session).lean(),
    Task.findById(timer.taskId, { departmentId: 1, siteId: 1 }).session(session).lean(),
  ]);
  const minutes = Math.min(
    Math.round((endedAt.getTime() - timer.startedAt.getTime()) / 60_000),
    settings.timerCapMinutes,
  );
  if (minutes < MIN_LOGGED_MINUTES || !task) return null;

  const now = new Date();
  const [entry] = await TimeEntry.create(
    [
      {
        userId: timer.userId,
        taskId: timer.taskId,
        subtaskId: timer.subtaskId,
        departmentId: task.departmentId,
        siteId: task.siteId,
        minutes,
        source: 'timer',
        stopReason: reason,
        startedAt: timer.startedAt,
        endedAt,
        localDay: toLocalDay(timer.startedAt, user?.timeZone ?? settings.defaultTimeZone),
        lockedAt: new Date(now.getTime() + settings.timeEntryLockHours * 3_600_000),
        needsCheck: reason === 'cap' || reason === 'end_of_day' || reason === 'idle',
      },
    ],
    { session },
  );
  return entry?.toObject() ?? null;
}

/** Stops a person's timer if it has run past a limit. Called on reads and by the scheduler. */
async function enforceLimits(timer: TimerDoc, now = new Date()): Promise<boolean> {
  const [settings, user] = await Promise.all([
    getSettings(),
    User.findById(timer.userId, { timeZone: 1 }).lean(),
  ]);
  const plan = overdueStop(timer, user?.timeZone ?? settings.defaultTimeZone, settings, now);
  if (!plan) return false;
  await withTransaction((session) => closeTimer(timer, plan.at, plan.reason, session));
  logger.info({ userId: timer.userId.toString(), reason: plan.reason }, 'timer stopped automatically');
  await emit('timer.auto_stopped', { userId: timer.userId, reason: plan.reason });
  return true;
}

/** Scheduled job: stop every forgotten timer (A1, PLUS-04). Safe to run any number of times. */
export async function stopForgottenTimers(now = new Date()): Promise<number> {
  let stopped = 0;
  for (const timer of await Timer.find().lean()) if (await enforceLimits(timer, now)) stopped += 1;
  return stopped;
}

/**
 * Stops the person's timer. With reason "idle" (nobody answered "Still working?") the run ends
 * at the last sign of activity, not now.
 */
export async function stopTimer(
  actor: Actor,
  reason: 'manual' | 'idle' = 'manual',
): Promise<TimeEntryDoc | null> {
  const timer = await Timer.findOne({ userId: actor._id }).lean();
  if (!timer) return null;
  if (await enforceLimits(timer)) return null; // it had already run out; that entry is on the fix-it card
  const endedAt = reason === 'idle' ? timer.lastActivityAt : new Date();
  return withTransaction((session) => closeTimer(timer, endedAt, reason, session));
}

/** Stops every timer on a task, e.g. when it is done, archived or deleted. */
export async function stopTimersOnTask(taskId: Types.ObjectId): Promise<void> {
  for (const timer of await Timer.find({ taskId }).lean()) {
    await withTransaction((session) => closeTimer(timer, new Date(), 'manual', session));
  }
}

/** Deactivation hook: runs inside the people module's transaction (AUTH-08). */
export async function stopTimerOfUser(userId: Types.ObjectId, session: ClientSession): Promise<void> {
  const timer = await Timer.findOne({ userId }).session(session).lean();
  if (timer) await closeTimer(timer, new Date(), 'manual', session);
}

// ── Running timer ───────────────────────────────────────────────────────────

export async function currentTimer(actor: Actor): Promise<{ timer: TimerDoc; task: TaskDoc } | null> {
  const timer = await Timer.findOne({ userId: actor._id }).lean();
  if (!timer || (await enforceLimits(timer))) return null;
  const task = await Task.findById(timer.taskId).lean();
  if (!task) return null;
  return { timer, task };
}

export async function timerLimits(actor: Actor, timer: TimerDoc) {
  const settings = await getSettings();
  return {
    autoStopAt: autoStopAt(timer, actor.timeZone, settings.timerCapMinutes).at,
    idlePromptMinutes: settings.idlePromptMinutes,
  };
}

/** TIME-01: starting a timer stops (and logs) the one already running. */
export async function startTimer(
  actor: Actor,
  input: StartTimerInput,
): Promise<{ timer: TimerDoc; task: TaskDoc }> {
  const task = await getVisibleTask(actor, input.taskId);
  if (!canEditTask(actor, accessView(task))) throw errors.forbidden();
  if (task.archivedAt) throw errors.conflict('Restore the task before timing it.');
  if (task.status === 'done') throw errors.conflict('This task is done. Reopen it to log more time.');
  if (input.subtaskId && !task.subtasks.some((subtask) => sameId(subtask._id, input.subtaskId)))
    throw errors.notFound('This subtask');

  const existing = await Timer.findOne({ userId: actor._id }).lean();
  if (existing?.startRequestId === input.requestId) return { timer: existing, task }; // repeated tap
  if (existing) await enforceLimits(existing);

  try {
    const timer = await withTransaction(async (session) => {
      const running = await Timer.findOne({ userId: actor._id }).session(session).lean();
      if (running) await closeTimer(running, new Date(), 'switched', session);
      const now = new Date();
      const [created] = await Timer.create(
        [
          {
            userId: actor._id,
            taskId: task._id,
            subtaskId: oidOrNull(input.subtaskId),
            startedAt: now,
            lastActivityAt: now,
            startRequestId: input.requestId,
          },
        ],
        { session },
      );
      if (!created) throw new Error('Timer was not created');
      // TASK-03: starting the clock means the work has started.
      const started = await Task.updateOne(
        { _id: task._id, status: 'todo' },
        { $set: { status: 'in_progress' } },
        { session },
      );
      if (started.modifiedCount > 0) {
        await recordActivity(
          {
            actorId: actor._id,
            action: 'task.start',
            entityType: 'task',
            entityId: task._id,
            departmentId: task.departmentId,
            summary: `${actor.name} started a timer on ${task.code}`,
            before: { status: 'todo' },
            after: { status: 'in_progress' },
          },
          session,
        );
      }
      return created.toObject();
    });
    return { timer, task: { ...task, status: task.status === 'todo' ? 'in_progress' : task.status } };
  } catch (error) {
    if (isDuplicateKey(error))
      throw new AppError(
        409,
        'TIMER_ALREADY_RUNNING',
        'A timer just started on another device. Reload to see it.',
      );
    throw error;
  }
}

/** "Still working?" → yes. Also sent while the person is active in the app. */
export async function touchTimer(actor: Actor): Promise<void> {
  await Timer.updateOne({ userId: actor._id }, { $set: { lastActivityAt: new Date() } });
}

// ── Time entries ────────────────────────────────────────────────────────────

export async function logTime(actor: Actor, input: LogTimeInput): Promise<TimeEntryDoc> {
  const task = await getVisibleTask(actor, input.taskId);
  if (!canEditTask(actor, accessView(task))) throw errors.forbidden();
  if (input.localDay > toLocalDay(new Date(), actor.timeZone))
    throw new AppError(400, 'VALIDATION_FAILED', 'Time cannot be logged for a future day.', {
      field: 'localDay',
    });
  if (input.subtaskId && !task.subtasks.some((subtask) => sameId(subtask._id, input.subtaskId)))
    throw errors.notFound('This subtask');
  if (input.requestId) {
    const repeated = await TimeEntry.findOne({ userId: actor._id, requestId: input.requestId }).lean();
    if (repeated) return repeated;
  }
  const settings = await getSettings();
  try {
    const entry = await TimeEntry.create({
      userId: actor._id,
      taskId: task._id,
      subtaskId: oidOrNull(input.subtaskId),
      departmentId: task.departmentId,
      siteId: task.siteId,
      minutes: input.minutes,
      source: input.source ?? 'manual',
      localDay: input.localDay,
      note: input.note ?? null,
      requestId: input.requestId ?? null,
      lockedAt: new Date(Date.now() + settings.timeEntryLockHours * 3_600_000),
    });
    return entry.toObject();
  } catch (error) {
    const repeated =
      isDuplicateKey(error) && input.requestId
        ? await TimeEntry.findOne({ userId: actor._id, requestId: input.requestId }).lean()
        : null;
    if (repeated) return repeated;
    throw error;
  }
}

export async function listEntries(actor: Actor, query: ListTimeEntriesQuery): Promise<TimeEntryDoc[]> {
  if (query.from > query.to || addDays(query.from, MAX_RANGE_DAYS) < query.to)
    throw new AppError(400, 'VALIDATION_FAILED', `Choose a range of at most ${MAX_RANGE_DAYS} days.`, {
      field: 'to',
    });
  const filter: Record<string, unknown> = { ...LIVE, localDay: { $gte: query.from, $lte: query.to } };
  if (query.taskId) {
    const task = await getVisibleTask(actor, query.taskId);
    filter.taskId = task._id;
    if (query.userId) filter.userId = oid(query.userId);
  } else {
    const userId = query.userId ?? actor.id;
    const person = await User.findById(userId, { departmentId: 1 }).lean();
    if (
      !person ||
      !canSeeTimeOf(actor, { id: userId, departmentId: person.departmentId?.toString() ?? null })
    )
      throw errors.notFound('This person');
    filter.userId = person._id;
  }
  return TimeEntry.find(filter).sort({ localDay: 1, startedAt: 1, createdAt: 1 }).limit(2000).lean();
}

async function editableEntry(actor: Actor, id: string, reason: string | undefined): Promise<TimeEntryDoc> {
  const entry = Types.ObjectId.isValid(id) ? await TimeEntry.findOne({ _id: id, ...LIVE }).lean() : null;
  if (!entry) throw errors.notFound('This time entry');
  const owner = await User.findById(entry.userId, { departmentId: 1 }).lean();
  if (
    !canSeeTimeOf(actor, {
      id: entry.userId.toString(),
      departmentId: owner?.departmentId?.toString() ?? null,
    })
  )
    throw errors.notFound('This time entry');
  if (!canEditEntry(actor, entry))
    throw new AppError(403, 'TIME_ENTRY_LOCKED', 'This entry is locked. Ask an Admin to correct it.');
  if (needsReason(actor, entry) && !reason)
    throw new AppError(400, 'VALIDATION_FAILED', 'Say why you are changing it.', { field: 'reason' });
  return entry;
}

export async function updateEntry(
  actor: Actor,
  id: string,
  input: UpdateTimeEntryInput,
): Promise<TimeEntryDoc> {
  const entry = await editableEntry(actor, id, input.reason);
  const owner = await User.findById(entry.userId, { timeZone: 1 }).lean();
  if (input.localDay && input.localDay > toLocalDay(new Date(), owner?.timeZone ?? actor.timeZone))
    throw new AppError(400, 'VALIDATION_FAILED', 'Time cannot be logged for a future day.', {
      field: 'localDay',
    });
  const { reason, ...changes } = input;
  const updated = await TimeEntry.findByIdAndUpdate(
    entry._id,
    { $set: { ...changes, needsCheck: false } },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This time entry');
  const before = { minutes: entry.minutes, localDay: entry.localDay, note: entry.note };
  await recordActivity({
    actorId: actor._id,
    action: 'time.updated',
    entityType: 'timeEntry',
    entityId: entry._id,
    departmentId: entry.departmentId,
    summary: `${actor.name} changed a time entry${reason ? `: ${reason}` : ''}`,
    before,
    after: { ...changes, ...(reason ? { reason } : {}) },
  });
  return updated;
}

export async function deleteEntry(actor: Actor, id: string, reason: string | undefined): Promise<void> {
  const entry = await editableEntry(actor, id, reason);
  await TimeEntry.updateOne({ _id: entry._id }, { $set: { deletedAt: new Date() } });
  await recordActivity({
    actorId: actor._id,
    action: 'time.deleted',
    entityType: 'timeEntry',
    entityId: entry._id,
    departmentId: entry.departmentId,
    summary: `${actor.name} removed ${entry.minutes} min logged on ${entry.localDay}${reason ? `: ${reason}` : ''}`,
    before: { minutes: entry.minutes, localDay: entry.localDay },
  });
}

/** PLUS-04: "these hours are right" on the morning fix-it card. */
export async function confirmEntry(actor: Actor, id: string): Promise<TimeEntryDoc> {
  const entry = await TimeEntry.findOneAndUpdate(
    { _id: id, userId: actor._id, ...LIVE },
    { $set: { needsCheck: false } },
    { new: true },
  ).lean();
  if (!entry) throw errors.notFound('This time entry');
  return entry;
}

/** Entries the system stopped that the person has not checked yet. */
export async function entriesNeedingCheck(actor: Actor): Promise<TimeEntryDoc[]> {
  return TimeEntry.find({ userId: actor._id, needsCheck: true, ...LIVE })
    .sort({ startedAt: -1 })
    .limit(10)
    .lean();
}

/** Minutes logged on a task (shown on the task page). */
export async function minutesOnTask(taskId: Types.ObjectId): Promise<number> {
  const [result] = await TimeEntry.aggregate<{ total: number }>([
    { $match: { taskId, deletedAt: null } },
    { $group: { _id: null, total: { $sum: '$minutes' } } },
  ]);
  return result?.total ?? 0;
}

/** Task code and title for a list of entries, in one query. */
export async function tasksFor(
  entries: Pick<TimeEntryDoc, 'taskId'>[],
): Promise<Map<string, Pick<TaskDoc, 'code' | 'title'>>> {
  const ids = [...new Set(entries.map((entry) => entry.taskId.toString()))];
  const tasks = await Task.find({ _id: { $in: ids } }, { code: 1, title: 1 }).lean();
  return new Map(tasks.map((task) => [task._id.toString(), task]));
}
