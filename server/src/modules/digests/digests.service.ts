/**
 * Email digests (PLUS-05). Each morning after the company's digest time:
 * - the Owner gets the team summary (yesterday's hours, overdue, blockers, missing numbers),
 *   and on the first day of the week a summary of last week;
 * - everyone else gets their day plan, when there is something on it.
 * People turn it off under "Morning summary email" in their notification settings. Each digest
 * is sent at most once per person per day (a unique index on `digestRuns`).
 */
import { addDays, toLocalDay, weekStartOf, type LocalDay } from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';
import { env } from '../../config/env';
import { actorForUser } from '../../lib/actor';
import { emailLayout, isEmailEnabled, sendMail, type MailMessage } from '../../lib/mailer';
import { report } from '../insight/reports.service';
import { wants } from '../notifications';
import { Department, getSettings, loadCalendar, Site } from '../org';
import { User, type UserDoc } from '../people/user.model';
import { SiteWeek } from '../sites/sites.models';
import { LIVE, staleReviewCount, Task } from '../tasks';
import { TimeEntry } from '../time';

type DigestKind = 'owner_daily' | 'owner_weekly' | 'person_daily';

interface DigestRunDoc {
  userId: Types.ObjectId;
  day: string;
  kind: DigestKind;
  createdAt: Date;
}
const digestRunSchema = new Schema<DigestRunDoc>({
  userId: { type: Schema.Types.ObjectId, required: true },
  day: { type: String, required: true },
  kind: { type: String, required: true },
  createdAt: { type: Date, default: () => new Date(), expires: 60 * 24 * 3600 },
});
digestRunSchema.index({ userId: 1, day: 1, kind: 1 }, { unique: true });
const DigestRun = model<DigestRunDoc>('DigestRun', digestRunSchema, 'digestRuns');

/** Claims a send; false when this digest already went out today. */
async function claim(userId: Types.ObjectId, day: string, kind: DigestKind): Promise<boolean> {
  try {
    await DigestRun.create({ userId, day, kind });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

const hours = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`;
const bullet = (text: string) => `• ${text}`;

function message(user: Pick<UserDoc, 'email'>, subject: string, lines: string[], link = '/'): MailMessage {
  const url = `${env().APP_URL}${link}`;
  return {
    to: user.email,
    subject,
    text: `${lines.join('\n')}\n\n${url}`,
    html: emailLayout(subject, lines, { label: 'Open GeekOS', url }),
  };
}

/** The Owner's morning summary. */
export async function ownerDailyLines(today: LocalDay, weekendDays: number[]): Promise<string[]> {
  const yesterday = addDays(today, -1);
  const [byDept, departments, overdue, blocked, stale, people] = await Promise.all([
    TimeEntry.aggregate<{ _id: Types.ObjectId; minutes: number }>([
      { $match: { deletedAt: null, localDay: yesterday } },
      { $group: { _id: '$departmentId', minutes: { $sum: '$minutes' } } },
    ]),
    Department.find({}, { name: 1 }).lean(),
    Task.find(
      {
        ...LIVE,
        archivedAt: null,
        status: { $in: ['todo', 'in_progress', 'in_review'] },
        dueDay: { $lt: today },
      },
      { code: 1, title: 1, dueDay: 1 },
    )
      .sort({ dueDay: 1 })
      .lean(),
    Task.find(
      { ...LIVE, archivedAt: null, status: { $in: ['todo', 'in_progress'] }, blockedByTaskId: { $ne: null } },
      { code: 1, title: 1 },
    )
      .limit(5)
      .lean(),
    staleReviewCount(),
    User.find({ status: 'active' }, { name: 1, workDays: 1, holidayGroups: 1 }).lean(),
  ]);
  const deptName = new Map(departments.map((row) => [row._id.toString(), row.name]));
  const total = byDept.reduce((sum, row) => sum + row.minutes, 0);
  const lines = [`Yesterday the team logged ${hours(total)}.`];
  for (const row of byDept.sort((a, b) => b.minutes - a.minutes))
    lines.push(bullet(`${deptName.get(row._id.toString()) ?? 'Other'}: ${hours(row.minutes)}`));

  lines.push(
    overdue.length
      ? `${overdue.length} task${overdue.length === 1 ? ' is' : 's are'} overdue:`
      : 'Nothing is overdue.',
  );
  for (const task of overdue.slice(0, 5))
    lines.push(bullet(`${task.code} ${task.title} (due ${task.dueDay})`));
  if (blocked.length) {
    lines.push('Blocked:');
    for (const task of blocked) lines.push(bullet(`${task.code} ${task.title}`));
  }
  if (stale) lines.push(`${stale} item${stale === 1 ? '' : 's'} waiting for review for over 24 hours.`);

  const lastWeek = addDays(weekStartOf(today, weekendDays), -7);
  const sites = await Site.find({}, { domain: 1 }).lean();
  const filled = new Set(
    (await SiteWeek.find({ weekStartDay: lastWeek }, { siteId: 1 }).lean()).map((row) =>
      row.siteId.toString(),
    ),
  );
  const missing = sites.filter((site) => !filled.has(site._id.toString()));
  if (missing.length)
    lines.push(`Last week’s numbers missing: ${missing.map((site) => site.domain).join(', ')}.`);

  const calendar = await loadCalendar(people, today, today);
  const away = people.filter((person) => calendar.kind(person, today) === 'leave');
  if (away.length) lines.push(`On leave today: ${away.map((person) => person.name).join(', ')}.`);
  return lines;
}

/** One person's day plan; empty when there is nothing to tell. */
export async function personDailyLines(user: Pick<UserDoc, '_id'>, today: LocalDay): Promise<string[]> {
  const [dueToday, overdue, toReview] = await Promise.all([
    Task.find(
      {
        ...LIVE,
        archivedAt: null,
        ownerId: user._id,
        status: { $in: ['todo', 'in_progress'] },
        dueDay: today,
      },
      { code: 1, title: 1 },
    ).lean(),
    Task.find(
      {
        ...LIVE,
        archivedAt: null,
        ownerId: user._id,
        status: { $in: ['todo', 'in_progress'] },
        dueDay: { $lt: today },
      },
      { code: 1, title: 1, dueDay: 1 },
    ).lean(),
    Task.countDocuments({ ...LIVE, archivedAt: null, reviewerId: user._id, status: 'in_review' }),
  ]);
  if (!dueToday.length && !overdue.length && !toReview) return [];
  const lines: string[] = [];
  if (dueToday.length) {
    lines.push('Due today:');
    for (const task of dueToday) lines.push(bullet(`${task.code} ${task.title}`));
  }
  if (overdue.length) {
    lines.push('Overdue:');
    for (const task of overdue) lines.push(bullet(`${task.code} ${task.title} (due ${task.dueDay})`));
  }
  if (toReview) lines.push(`${toReview} task${toReview === 1 ? '' : 's'} waiting for your review.`);
  return lines;
}

/** Last week in numbers, for the Owner on the first day of the week. */
async function ownerWeeklyLines(owner: UserDoc, today: LocalDay, weekendDays: number[]): Promise<string[]> {
  const from = addDays(weekStartOf(today, weekendDays), -7);
  const data = await report(actorForUser(owner), { from, to: addDays(from, 6) });
  const { kpis } = data;
  const capacity = kpis.capacityMinutes
    ? Math.round((kpis.loggedMinutes / kpis.capacityMinutes) * 100)
    : null;
  return [
    `Week of ${from}:`,
    bullet(`Hours: ${hours(kpis.loggedMinutes)}${capacity === null ? '' : ` (${capacity}% of capacity)`}`),
    bullet(`Finished ${kpis.done} of ${kpis.due} tasks due`),
    bullet(`On time: ${kpis.onTimePct === null ? '—' : `${kpis.onTimePct}%`}`),
    bullet(`Average day: ${kpis.averageDayMinutes === null ? '—' : hours(kpis.averageDayMinutes)}`),
  ];
}

/** Runs from the job every few minutes; sends whatever is due and not yet sent today. */
export async function sendDigests(now = new Date()): Promise<number> {
  if (!isEmailEnabled()) return 0;
  const settings = await getSettings();
  const today = toLocalDay(now, settings.defaultTimeZone);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: settings.defaultTimeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  if (time < settings.digestTime) return 0;

  const people = await User.find({ status: 'active' }).lean();
  const calendar = await loadCalendar(people, today, today);
  const firstDayOfWeek = weekStartOf(today, settings.weekendDays) === today;
  const messages: MailMessage[] = [];
  let ownerLines: string[] | null = null;
  for (const person of people) {
    if (!wants(person, 'digest', 'email')) continue;
    if (person.role === 'owner') {
      if (await claim(person._id, today, 'owner_daily')) {
        ownerLines ??= await ownerDailyLines(today, settings.weekendDays);
        messages.push(message(person, `GeekOS morning summary · ${today}`, ownerLines, '/command'));
      }
      if (firstDayOfWeek && (await claim(person._id, today, 'owner_weekly')))
        messages.push(
          message(
            person,
            `GeekOS weekly summary`,
            await ownerWeeklyLines(person, today, settings.weekendDays),
            '/reports',
          ),
        );
      continue;
    }
    if (calendar.kind(person, today) !== 'work') continue;
    const lines = await personDailyLines(person, today);
    if (lines.length && (await claim(person._id, today, 'person_daily')))
      messages.push(message(person, `Your day · ${today}`, lines));
  }
  await sendMail(messages);
  return messages.length;
}
