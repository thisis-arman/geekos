/**
 * Wall screen (WALL-01–02). Signed-in Owner/Admin/Lead can open it, and a TV that is not signed
 * in can use a read-only link. Only the token's hash is stored; making a new link revokes the old.
 */
import { toLocalDay, type WallLinkStatus, type WallView } from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { hashToken, randomToken, safeEqual } from '../../lib/tokens';
import { type Actor } from '../../types/actor';
import { Checkin } from '../checkins/checkin.model';
import { Department, getSettings, loadCalendar, Site } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User } from '../people/user.model';
import { LIVE, staleReviewCount, Task } from '../tasks';
import { TimeEntry, Timer } from '../time';

interface WallLinkDoc {
  _id: string;
  tokenHash: string;
  createdById: Types.ObjectId;
  createdAt: Date;
}
const WallLink = model<WallLinkDoc>(
  'WallLink',
  new Schema<WallLinkDoc>({
    _id: { type: String, default: 'wall' },
    tokenHash: { type: String, required: true },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: () => new Date() },
  }),
  'wallLinks',
);

function requireManager(actor: Actor): void {
  if (!isOwnerOrAdmin(actor)) throw errors.forbidden('Only the Owner and Admins manage the wall link.');
}

export async function wallLinkStatus(actor: Actor): Promise<WallLinkStatus> {
  requireManager(actor);
  const link = await WallLink.findById('wall').lean();
  return { active: Boolean(link), createdAt: link?.createdAt.toISOString() ?? null };
}

/** Makes a new link (the old one stops working). The token is shown once. */
export async function createWallLink(actor: Actor): Promise<{ token: string }> {
  requireManager(actor);
  const token = randomToken();
  await WallLink.findOneAndUpdate(
    { _id: 'wall' },
    { $set: { tokenHash: hashToken(token), createdById: actor._id, createdAt: new Date() } },
    { upsert: true },
  );
  return { token };
}

export async function revokeWallLink(actor: Actor): Promise<void> {
  requireManager(actor);
  await WallLink.deleteOne({ _id: 'wall' });
}

export async function checkWallToken(token: string): Promise<void> {
  const link = await WallLink.findById('wall').lean();
  if (!link || !safeEqual(link.tokenHash, hashToken(token))) throw errors.notFound('This wall link');
}

/** Extra numbers for the wall (customer service today plugs in here, SITE-*). */
type WallCsSource = (day: string) => Promise<WallView['customerService']>;
let csSource: WallCsSource = async () => [];
export function setWallCustomerServiceSource(source: WallCsSource): void {
  csSource = source;
}

export function requireWallViewer(actor: Actor): void {
  if (!isOwnerOrAdmin(actor) && actor.role !== 'lead') throw errors.notFound('This page');
}

/** The whole company: the wall hangs in the office for everyone. */
export async function wallView(): Promise<WallView> {
  const settings = await getSettings();
  const day = toLocalDay(new Date(), settings.defaultTimeZone);
  const [timers, departments, minutes, doneToday, people, checkins, overdue, stale, behind, customerService] =
    await Promise.all([
      Timer.find({}).lean(),
      Department.find({}, { name: 1, color: 1 }).sort({ name: 1 }).lean(),
      TimeEntry.aggregate<{ _id: Types.ObjectId; minutes: number }>([
        { $match: { deletedAt: null, localDay: day } },
        { $group: { _id: '$departmentId', minutes: { $sum: '$minutes' } } },
      ]),
      Task.find(
        { ...LIVE, status: 'done', doneAt: { $gte: new Date(Date.now() - 36 * 3_600_000) } },
        { departmentId: 1, doneAt: 1 },
      ).lean(),
      User.find({ status: 'active' }, { name: 1, workDays: 1, holidayGroups: 1, departmentId: 1 }).lean(),
      Checkin.find({ day }, { userId: 1 }).lean(),
      Task.countDocuments({
        ...LIVE,
        archivedAt: null,
        status: { $in: ['todo', 'in_progress', 'in_review'] },
        dueDay: { $lt: day },
      }),
      staleReviewCount(),
      Site.find({ health: 'behind' }, { domain: 1 }).lean(),
      csSource(day),
    ]);
  const [tasks, users] = await Promise.all([
    Task.find(
      { _id: { $in: timers.map((timer) => timer.taskId) } },
      { code: 1, title: 1, departmentId: 1 },
    ).lean(),
    User.find({ _id: { $in: timers.map((timer) => timer.userId) } }, { name: 1, departmentId: 1 }).lean(),
  ]);
  const calendar = await loadCalendar(people, day, day);
  const checkedIn = new Set(checkins.map((row) => row.userId.toString()));
  const missing = people.filter(
    (person) => calendar.kind(person, day) === 'work' && !checkedIn.has(person._id.toString()),
  ).length;
  const doneTodayRows = doneToday.filter(
    (task) => task.doneAt && toLocalDay(task.doneAt, settings.defaultTimeZone) === day,
  );

  const alerts: WallView['alerts'] = [];
  if (overdue) alerts.push({ kind: 'overdue', text: `${overdue} task${overdue === 1 ? '' : 's'} overdue` });
  if (stale) alerts.push({ kind: 'stale_review', text: `${stale} waiting for review over 24 h` });
  for (const site of behind) alerts.push({ kind: 'site_behind', text: `${site.domain} is behind` });
  if (missing) alerts.push({ kind: 'no_checkin', text: `${missing} not checked in yet` });

  return {
    day,
    generatedAt: new Date().toISOString(),
    working: timers.flatMap((timer) => {
      const task = tasks.find((row) => row._id.toString() === timer.taskId.toString());
      const user = users.find((row) => row._id.toString() === timer.userId.toString());
      if (!task || !user) return [];
      const initials = user.name
        .split(/\s+/)
        .map((part) => part[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase();
      return [
        {
          userId: user._id.toString(),
          name: user.name,
          initials,
          departmentId: task.departmentId.toString(),
          code: task.code,
          title: task.title,
          startedAt: timer.startedAt.toISOString(),
        },
      ];
    }),
    departments: departments.map((department) => ({
      departmentId: department._id.toString(),
      name: department.name,
      color: department.color,
      minutes: minutes.find((row) => row._id.toString() === department._id.toString())?.minutes ?? 0,
      done: doneTodayRows.filter((task) => task.departmentId.toString() === department._id.toString()).length,
    })),
    alerts,
    customerService,
  };
}
