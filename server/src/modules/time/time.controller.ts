/** HTTP layer for timers (/timer) and time entries (/time-entries). */
import {
  deleteTimeEntrySchema,
  listTimeEntriesQuerySchema,
  logTimeSchema,
  objectIdSchema,
  startTimerSchema,
  stopTimerSchema,
  updateTimeEntrySchema,
} from '@geekos/shared';
import { type Request, type Response } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validated } from '../../middleware/validate';
import { toTimeEntryView, toTimerView } from './time.serializer';
import * as time from './time.service';
import { type TimeEntryDoc } from './timeEntry.model';

const idParams = z.object({ id: objectIdSchema });

export const timeSchemas = {
  start: { body: startTimerSchema },
  stop: { body: stopTimerSchema },
  log: { body: logTimeSchema },
  list: { query: listTimeEntriesQuerySchema },
  update: { params: idParams, body: updateTimeEntrySchema },
  remove: { params: idParams, body: deleteTimeEntrySchema },
  byId: { params: idParams },
};

async function entryViews(req: Request, entries: TimeEntryDoc[]) {
  const actor = actorOf(req);
  const tasks = await time.tasksFor(entries);
  return entries.map((entry) => toTimeEntryView(entry, actor, tasks.get(entry.taskId.toString()) ?? null));
}

export async function getTimer(req: Request, res: Response) {
  const actor = actorOf(req);
  const running = await time.currentTimer(actor);
  res.json(
    running ? toTimerView(running.timer, running.task, await time.timerLimits(actor, running.timer)) : null,
  );
}
export async function start(req: Request, res: Response) {
  const { body } = validated(req, timeSchemas.start);
  const actor = actorOf(req);
  const { timer, task } = await time.startTimer(actor, body);
  res.json(toTimerView(timer, task, await time.timerLimits(actor, timer)));
}
export async function stop(req: Request, res: Response) {
  const { body } = validated(req, timeSchemas.stop);
  const entry = await time.stopTimer(actorOf(req), body.reason);
  res.json({ entry: entry ? (await entryViews(req, [entry]))[0] : null });
}
export async function activity(req: Request, res: Response) {
  await time.touchTimer(actorOf(req));
  res.status(204).end();
}

export async function list(req: Request, res: Response) {
  const { query } = validated(req, timeSchemas.list);
  res.json(await entryViews(req, await time.listEntries(actorOf(req), query)));
}
export async function needingCheck(req: Request, res: Response) {
  res.json(await entryViews(req, await time.entriesNeedingCheck(actorOf(req))));
}
export async function log(req: Request, res: Response) {
  const { body } = validated(req, timeSchemas.log);
  res.status(201).json((await entryViews(req, [await time.logTime(actorOf(req), body)]))[0]);
}
export async function update(req: Request, res: Response) {
  const { params, body } = validated(req, timeSchemas.update);
  res.json((await entryViews(req, [await time.updateEntry(actorOf(req), params.id, body)]))[0]);
}
export async function confirm(req: Request, res: Response) {
  const { params } = validated(req, timeSchemas.byId);
  res.json((await entryViews(req, [await time.confirmEntry(actorOf(req), params.id)]))[0]);
}
export async function remove(req: Request, res: Response) {
  const { params, body } = validated(req, timeSchemas.remove);
  await time.deleteEntry(actorOf(req), params.id, body.reason);
  res.status(204).end();
}
