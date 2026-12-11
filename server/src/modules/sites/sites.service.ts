/**
 * Site numbers (SITE-01–05) and the customer service log (DAY-07, SITE-04).
 * Numbers are entered by the site's owner, the Lead of its department, or an Admin/Owner.
 */
import {
  addDays,
  dayOfWeek,
  toLocalDay,
  weekStartOf,
  type CsLogInput,
  type CsLogView,
  type CsWeekView,
  type LocalDay,
  type SitePageView,
  type SiteWeekInput,
  type SiteWeekNumbers,
  type SiteWeeksView,
} from '@geekos/shared';
import { type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { oid, sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { recordActivity } from '../activity/activity.service';
import { notify } from '../notifications';
import { getSettings, Site, type SiteDoc } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User } from '../people/user.model';
import { LIVE, Task } from '../tasks';
import { TimeEntry } from '../time';
import { CsLog, SiteWeek, type SiteWeekDoc } from './sites.models';

const TREND_WEEKS = 12;

function canSee(actor: Actor, site: Pick<SiteDoc, 'departmentId'>): boolean {
  return (
    isOwnerOrAdmin(actor) || (actor.departmentId !== null && sameId(site.departmentId, actor.departmentId))
  );
}

export function canEnter(actor: Actor, site: Pick<SiteDoc, 'departmentId' | 'ownerId'>): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  if (site.ownerId && sameId(site.ownerId, actor._id)) return true;
  return actor.role === 'lead' && canSee(actor, site);
}

async function companyWeek(
  day?: LocalDay,
): Promise<{ today: LocalDay; weekStart: LocalDay; timeZone: string }> {
  const settings = await getSettings();
  const today = toLocalDay(new Date(), settings.defaultTimeZone);
  return {
    today,
    weekStart: weekStartOf(day ?? today, settings.weekendDays),
    timeZone: settings.defaultTimeZone,
  };
}

const numbers = (row: SiteWeekDoc): SiteWeekNumbers => ({
  weekStartDay: row.weekStartDay,
  sessions: row.sessions,
  orders: row.orders,
  leads: row.leads,
  note: row.note,
});
const filled = (row: SiteWeekDoc | undefined) =>
  Boolean(row && (row.sessions !== null || row.orders !== null || row.leads !== null));

/** The week shown defaults to last week: numbers are entered once a week is over. */
export async function siteWeeks(
  actor: Actor,
  query: { weekStartDay?: LocalDay; departmentId?: string },
): Promise<SiteWeeksView> {
  const { weekStart: thisWeek } = await companyWeek();
  const weekStartDay = query.weekStartDay
    ? (await companyWeek(query.weekStartDay)).weekStart
    : addDays(thisWeek, -7);
  const sites = (
    await Site.find(query.departmentId ? { departmentId: oid(query.departmentId) } : {})
      .sort({ domain: 1 })
      .lean()
  ).filter((site) => canSee(actor, site));
  const firstTrendWeek = addDays(weekStartDay, -7 * (TREND_WEEKS - 1));
  const rows = await SiteWeek.find({
    siteId: { $in: sites.map((site) => site._id) },
    weekStartDay: { $gte: addDays(firstTrendWeek, -7), $lte: weekStartDay },
  }).lean();
  const weeks = Array.from({ length: TREND_WEEKS }, (_, index) => addDays(firstTrendWeek, index * 7));
  const result = sites.map((site) => {
    const mine = new Map(
      rows.filter((row) => sameId(row.siteId, site._id)).map((row) => [row.weekStartDay, row]),
    );
    const week = mine.get(weekStartDay);
    const previous = mine.get(addDays(weekStartDay, -7));
    return {
      siteId: site._id.toString(),
      health: site.health,
      canEnter: canEnter(actor, site),
      week: week ? numbers(week) : null,
      previous: previous ? numbers(previous) : null,
      trend: weeks.map((day) => ({
        weekStartDay: day,
        orders: mine.get(day)?.orders ?? null,
        leads: mine.get(day)?.leads ?? null,
      })),
    };
  });
  return {
    weekStartDay,
    filled: result.filter((row) =>
      filled(rows.find((r) => sameId(r.siteId, row.siteId) && r.weekStartDay === weekStartDay)),
    ).length,
    total: result.length,
    rows: result,
  };
}

async function siteFor(actor: Actor, siteId: string): Promise<SiteDoc> {
  const site = await Site.findById(oid(siteId)).lean();
  if (!site || !canSee(actor, site)) throw errors.notFound('This site');
  return site;
}

export async function saveSiteWeek(actor: Actor, siteId: string, input: SiteWeekInput): Promise<void> {
  const site = await siteFor(actor, siteId);
  if (!canEnter(actor, site))
    throw errors.forbidden('Only the site owner, their Lead or an Admin enters these numbers.');
  const { weekStart: thisWeek } = await companyWeek();
  const weekStartDay = (await companyWeek(input.weekStartDay)).weekStart;
  if (weekStartDay > thisWeek)
    throw errors.validation([{ field: 'weekStartDay', message: 'That week has not started yet.' }]);
  const { health, ...values } = input;
  await SiteWeek.findOneAndUpdate(
    { siteId: site._id, weekStartDay },
    {
      $set: {
        sessions: values.sessions ?? null,
        orders: values.orders ?? null,
        leads: values.leads ?? null,
        note: values.note ?? null,
        enteredById: actor._id,
      },
    },
    { upsert: true },
  );
  if (health && health !== site.health) await Site.updateOne({ _id: site._id }, { $set: { health } });
  await recordActivity({
    actorId: actor._id,
    action: 'site.numbers_saved',
    entityType: 'site',
    entityId: site._id,
    departmentId: site.departmentId,
    summary: `Entered numbers for ${site.domain}, week of ${weekStartDay}`,
  });
}

/** SITE-05 */
export async function sitePage(actor: Actor, siteId: string): Promise<SitePageView> {
  const site = await siteFor(actor, siteId);
  const { weekStart } = await companyWeek();
  const since = addDays(weekStart, -7 * (TREND_WEEKS - 1));
  const settings = await getSettings();
  const [history, entries, open, done] = await Promise.all([
    SiteWeek.find({ siteId: site._id }).sort({ weekStartDay: -1 }).limit(52).lean(),
    TimeEntry.aggregate<{ _id: string; minutes: number }>([
      { $match: { deletedAt: null, siteId: site._id, localDay: { $gte: since } } },
      { $group: { _id: '$localDay', minutes: { $sum: '$minutes' } } },
    ]),
    Task.find(
      { ...LIVE, archivedAt: null, siteId: site._id, status: { $in: ['todo', 'in_progress', 'in_review'] } },
      { code: 1, title: 1, status: 1, dueDay: 1 },
    )
      .sort({ dueDay: 1 })
      .limit(50)
      .lean(),
    Task.find(
      { ...LIVE, siteId: site._id, status: 'done', doneAt: { $ne: null } },
      { code: 1, title: 1, doneAt: 1 },
    )
      .sort({ doneAt: -1 })
      .limit(20)
      .lean(),
  ]);
  const byWeek = new Map<string, number>();
  for (const row of entries) {
    const week = weekStartOf(row._id, settings.weekendDays);
    byWeek.set(week, (byWeek.get(week) ?? 0) + row.minutes);
  }
  return {
    siteId,
    health: site.health,
    canEnter: canEnter(actor, site),
    history: history.map(numbers),
    minutesByWeek: Array.from({ length: TREND_WEEKS }, (_, index) => addDays(since, index * 7)).map(
      (day) => ({ weekStartDay: day, minutes: byWeek.get(day) ?? 0 }),
    ),
    openTasks: open.map((task) => ({
      id: task._id.toString(),
      code: task.code,
      title: task.title,
      status: task.status,
      dueDay: task.dueDay,
    })),
    doneTasks: done.map((task) => ({
      id: task._id.toString(),
      code: task.code,
      title: task.title,
      doneAt: (task.doneAt as Date).toISOString(),
    })),
  };
}

/** SITE-03: on the first weekday after the week turns, remind owners whose numbers are missing. */
export async function remindMissingSiteNumbers(force = false): Promise<number> {
  const { today, weekStart } = await companyWeek();
  if (!force && dayOfWeek(today) !== 1) return 0; // Mondays
  const lastWeek = addDays(weekStart, -7);
  const sites = await Site.find({ ownerId: { $ne: null } }).lean();
  const done = new Set(
    (await SiteWeek.find({ weekStartDay: lastWeek, siteId: { $in: sites.map((site) => site._id) } }).lean())
      .filter(filled)
      .map((row) => row.siteId.toString()),
  );
  let sent = 0;
  for (const site of sites) {
    if (done.has(site._id.toString()) || !site.ownerId) continue;
    sent += await notify({
      userIds: [site.ownerId],
      type: 'site_numbers_missing',
      title: `Add last week’s numbers for ${site.domain}`,
      link: '/sites',
      dedupeKey: `site-numbers:${site._id.toString()}:${lastWeek}`,
    });
  }
  return sent;
}

/** REP-06: the month's site numbers for the client report. */
export async function monthNumbers(
  siteId: Types.ObjectId,
  month: string,
): Promise<{ label: string; value: string }[]> {
  const rows = await SiteWeek.find({
    siteId,
    weekStartDay: { $gte: `${month}-01`, $lte: `${month}-31` },
  }).lean();
  if (!rows.length) return [];
  const total = (key: 'sessions' | 'orders' | 'leads') =>
    rows.reduce((sum, row) => sum + (row[key] ?? 0), 0).toLocaleString('en');
  return [
    { label: 'Sessions', value: total('sessions') },
    { label: 'Orders', value: total('orders') },
    { label: 'Leads', value: total('leads') },
  ];
}

// ── Customer service log ────────────────────────────────────────────────────

const csView = (row: {
  day: string;
  chats: number;
  firstReplyMinutes: number | null;
  ordersConfirmed: number;
  complaints: number;
}): CsLogView => ({
  day: row.day,
  chats: row.chats,
  firstReplyMinutes: row.firstReplyMinutes,
  ordersConfirmed: row.ordersConfirmed,
  complaints: row.complaints,
});

export async function myCsLog(actor: Actor, day: LocalDay): Promise<CsLogView | null> {
  const row = await CsLog.findOne({ userId: actor._id, day }).lean();
  return row ? csView(row) : null;
}

/** A person logs their own day, today or up to 7 days back. */
export async function saveCsLog(actor: Actor, input: CsLogInput): Promise<CsLogView> {
  const { today } = await companyWeek();
  if (input.day > today || input.day < addDays(today, -7))
    throw errors.validation([{ field: 'day', message: 'Log today or the past week only.' }]);
  const row = await CsLog.findOneAndUpdate(
    { userId: actor._id, day: input.day },
    {
      $set: {
        chats: input.chats,
        firstReplyMinutes: input.firstReplyMinutes ?? null,
        ordersConfirmed: input.ordersConfirmed ?? 0,
        complaints: input.complaints ?? 0,
      },
    },
    { upsert: true, new: true },
  ).lean();
  return csView(row as NonNullable<typeof row>);
}

/** SITE-04: members see themselves, Leads their department, Owner/Admin everyone. */
export async function csWeek(actor: Actor, weekStartDay?: LocalDay): Promise<CsWeekView> {
  const { weekStart } = await companyWeek(weekStartDay);
  let userFilter: Record<string, unknown> = {};
  if (!isOwnerOrAdmin(actor)) {
    if (actor.role === 'lead' && actor.departmentId)
      userFilter = {
        userId: {
          $in: (await User.find({ departmentId: oid(actor.departmentId) }, { _id: 1 }).lean()).map(
            (user) => user._id,
          ),
        },
      };
    else userFilter = { userId: actor._id };
  }
  const rows = await CsLog.aggregate<{
    _id: Types.ObjectId;
    days: number;
    chats: number;
    replySum: number;
    replyCount: number;
    orders: number;
    complaints: number;
  }>([
    { $match: { ...userFilter, day: { $gte: weekStart, $lte: addDays(weekStart, 6) } } },
    {
      $group: {
        _id: '$userId',
        days: { $sum: 1 },
        chats: { $sum: '$chats' },
        replySum: { $sum: { $ifNull: [{ $multiply: ['$firstReplyMinutes', '$chats'] }, 0] } },
        replyCount: { $sum: { $cond: [{ $eq: ['$firstReplyMinutes', null] }, 0, '$chats'] } },
        orders: { $sum: '$ordersConfirmed' },
        complaints: { $sum: '$complaints' },
      },
    },
    { $sort: { chats: -1 } },
  ]);
  return {
    weekStartDay: weekStart,
    rows: rows.map((row) => ({
      userId: row._id.toString(),
      days: row.days,
      chats: row.chats,
      // Weighted by chats, so a busy day counts more than a quiet one.
      averageFirstReply: row.replyCount ? Math.round((row.replySum / row.replyCount) * 10) / 10 : null,
      ordersConfirmed: row.orders,
      complaints: row.complaints,
    })),
  };
}

/** WALL-01: customer service today, for the wall screen. */
export async function csToday(day: string): Promise<{ label: string; value: string }[]> {
  const rows = await CsLog.find({ day }).lean();
  if (!rows.length) return [];
  const chats = rows.reduce((sum, row) => sum + row.chats, 0);
  const replied = rows.filter((row) => row.firstReplyMinutes !== null);
  const weight = replied.reduce((sum, row) => sum + row.chats, 0);
  const average = weight
    ? replied.reduce((sum, row) => sum + (row.firstReplyMinutes ?? 0) * row.chats, 0) / weight
    : null;
  return [
    { label: 'Chats', value: String(chats) },
    { label: 'First reply', value: average === null ? '—' : `${Math.round(average)} min` },
    { label: 'Orders confirmed', value: String(rows.reduce((sum, row) => sum + row.ordersConfirmed, 0)) },
    { label: 'Complaints', value: String(rows.reduce((sum, row) => sum + row.complaints, 0)) },
  ];
}
