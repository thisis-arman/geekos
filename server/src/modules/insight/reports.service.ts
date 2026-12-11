/**
 * Reports (REP-01–06). PDFs are made by the browser from print-ready screens (Print → Save as
 * PDF), so the server only serves data and the CSV.
 */
import {
  addDays,
  monthOf,
  toLocalDay,
  type ClientReportView,
  type InsightQuery,
  type LocalDay,
  type ReportView,
} from '@geekos/shared';
import { type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { oid } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { getSettings, loadCalendar, Site } from '../org';
import { Compensation } from '../people/compensation.model';
import { User } from '../people/user.model';
import { LIVE, Task } from '../tasks';
import { TimeEntry } from '../time';
import { daysBetween, insightScope, type InsightScope } from './insight.scope';

type Bucket = ReportView['buckets'][number];

/** Days, or Monday-less "weeks" of 7 days from the start, when the range is over 14 days. */
function bucketsFor(from: LocalDay, to: LocalDay): Bucket[] {
  const days = daysBetween(from, to);
  if (days.length <= 14) return days.map((day) => ({ label: day.slice(5), from: day, to: day }));
  const buckets: Bucket[] = [];
  for (let index = 0; index < days.length; index += 7) {
    const start = days[index] as LocalDay;
    const end = days[Math.min(index + 6, days.length - 1)] as LocalDay;
    buckets.push({ label: `${start.slice(5)}–${end.slice(5)}`, from: start, to: end });
  }
  return buckets;
}

const entryMatch = (scope: InsightScope) => ({
  deletedAt: null,
  localDay: { $gte: scope.from, $lte: scope.to },
  ...(scope.departmentId ? { departmentId: scope.departmentId } : {}),
});

export async function report(actor: Actor, query: InsightQuery): Promise<ReportView> {
  const scope = await insightScope(actor, query);
  const settings = await getSettings();
  const inDept = scope.departmentId ? { departmentId: scope.departmentId } : {};
  const [perPersonDay, people, tasksDue] = await Promise.all([
    TimeEntry.aggregate<{
      _id: { userId: Types.ObjectId; day: string; dept: Types.ObjectId; site: Types.ObjectId | null };
      minutes: number;
    }>([
      { $match: entryMatch(scope) },
      {
        $group: {
          _id: { userId: '$userId', day: '$localDay', dept: '$departmentId', site: '$siteId' },
          minutes: { $sum: '$minutes' },
        },
      },
    ]),
    User.find({ status: 'active', ...inDept }, { workDays: 1, holidayGroups: 1 }).lean(),
    Task.find(
      { ...LIVE, ...inDept, archivedAt: null, firstDueDay: { $gte: scope.from, $lte: scope.to } },
      { status: 1, doneAt: 1, firstDueDay: 1 },
    ).lean(),
  ]);

  const buckets = bucketsFor(scope.from, scope.to);
  const sum = <K extends string>(key: (row: (typeof perPersonDay)[number]) => K) => {
    const totals = new Map<K, number>();
    for (const row of perPersonDay) totals.set(key(row), (totals.get(key(row)) ?? 0) + row.minutes);
    return [...totals.entries()].sort((a, b) => b[1] - a[1]);
  };

  const userIds = [...new Set(perPersonDay.map((row) => row._id.userId.toString()))];
  const timesheet = userIds.map((userId) => {
    const rows = perPersonDay.filter((row) => row._id.userId.toString() === userId);
    const minutes = buckets.map((bucket) =>
      rows
        .filter((row) => row._id.day >= bucket.from && row._id.day <= bucket.to)
        .reduce((total, row) => total + row.minutes, 0),
    );
    return { userId, minutes, total: minutes.reduce((total, value) => total + value, 0) };
  });
  timesheet.sort((a, b) => b.total - a.total);

  // Cost by site (Owner only): each person's monthly salary ÷ their monthly working hours.
  const rates = actor.role === 'owner' ? await minuteRates(userIds, settings.hoursPerDay) : null;
  const bySite = sum((row) => row._id.site?.toString() ?? 'none').map(([siteId, minutes]) => {
    let cost: { amount: number; currency: string } | null = null;
    if (rates) {
      const rows = perPersonDay.filter((row) => (row._id.site?.toString() ?? 'none') === siteId);
      const amount = rows.reduce(
        (total, row) => total + row.minutes * (rates.get(row._id.userId.toString())?.perMinute ?? 0),
        0,
      );
      cost = { amount: Math.round(amount), currency: settings.payrollCurrency };
    }
    return { siteId: siteId === 'none' ? null : siteId, minutes, cost };
  });

  const calendar = await loadCalendar(people, scope.from, scope.to);
  const workDays = daysBetween(scope.from, scope.to).reduce(
    (total, day) => total + people.filter((person) => calendar.kind(person, day) === 'work').length,
    0,
  );
  const done = tasksDue.filter((task) => task.status === 'done');
  const onTime = done.filter(
    (task) => task.doneAt && task.firstDueDay && toLocalDay(task.doneAt, scope.timeZone) <= task.firstDueDay,
  ).length;
  const personDays = new Set(perPersonDay.map((row) => `${row._id.userId.toString()}|${row._id.day}`)).size;
  const logged = perPersonDay.reduce((total, row) => total + row.minutes, 0);

  return {
    from: scope.from,
    to: scope.to,
    departmentId: scope.departmentId?.toString() ?? null,
    buckets,
    timesheet,
    byDepartment: sum((row) => row._id.dept.toString()).map(([departmentId, minutes]) => ({
      departmentId,
      minutes,
    })),
    byPerson: sum((row) => row._id.userId.toString()).map(([userId, minutes]) => ({ userId, minutes })),
    bySite,
    kpis: {
      loggedMinutes: logged,
      capacityMinutes: workDays * settings.hoursPerDay * 60,
      done: done.length,
      due: tasksDue.length,
      onTimePct: done.length ? Math.round((onTime / done.length) * 100) : null,
      averageDayMinutes: personDays ? Math.round(logged / personDays) : null,
    },
  };
}

/** Salary per minute, in whole currency units, assuming ~4.33 weeks of working days a month. */
async function minuteRates(
  userIds: string[],
  hoursPerDay: number,
): Promise<Map<string, { perMinute: number }>> {
  const [pay, users] = await Promise.all([
    Compensation.find({ userId: { $in: userIds.map((id) => oid(id)) }, salary: { $ne: null } }).lean(),
    User.find({ _id: { $in: userIds.map((id) => oid(id)) } }, { workDays: 1 }).lean(),
  ]);
  const rates = new Map<string, { perMinute: number }>();
  for (const row of pay) {
    const user = users.find((candidate) => candidate._id.toString() === row.userId.toString());
    const monthlyMinutes = (user?.workDays.length ?? 5) * 4.33 * hoursPerDay * 60;
    if (row.salary && monthlyMinutes > 0)
      rates.set(row.userId.toString(), { perMinute: row.salary.amountMinor / 100 / monthlyMinutes });
  }
  return rates;
}

/** Byte-order mark so Excel opens the CSV as UTF-8 (Bangla names stay readable). */
const BOM = String.fromCharCode(0xfeff);

const csvCell = (value: string | number | null) => {
  const text = value === null ? '' : String(value);
  // Quote everything with commas, quotes or line breaks; neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** REP-05: every time entry in scope as CSV, one line per entry. */
export async function timeEntriesCsv(
  actor: Actor,
  query: InsightQuery,
): Promise<{ filename: string; body: string }> {
  const scope = await insightScope(actor, query);
  const entries = await TimeEntry.find(entryMatch(scope)).sort({ localDay: 1, startedAt: 1 }).lean();
  const [users, tasks, sites] = await Promise.all([
    User.find(
      { _id: { $in: [...new Set(entries.map((entry) => entry.userId.toString()))].map((id) => oid(id)) } },
      { name: 1 },
    ).lean(),
    Task.find(
      { _id: { $in: [...new Set(entries.map((entry) => entry.taskId.toString()))].map((id) => oid(id)) } },
      { code: 1, title: 1 },
    ).lean(),
    Site.find({}, { domain: 1 }).lean(),
  ]);
  const name = new Map(users.map((user) => [user._id.toString(), user.name]));
  const task = new Map(tasks.map((row) => [row._id.toString(), row]));
  const site = new Map(sites.map((row) => [row._id.toString(), row.domain]));
  const lines = [['Day', 'Person', 'Task', 'Title', 'Site', 'Minutes', 'Hours', 'Source', 'Note'].join(',')];
  for (const entry of entries) {
    const row = task.get(entry.taskId.toString());
    lines.push(
      [
        entry.localDay,
        name.get(entry.userId.toString()) ?? '',
        row?.code ?? '',
        row?.title ?? '',
        entry.siteId ? (site.get(entry.siteId.toString()) ?? '') : '',
        entry.minutes,
        (entry.minutes / 60).toFixed(2),
        entry.source,
        entry.note,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  const body = `${BOM}${lines.join('\r\n')}\r\n`;
  return { filename: `geekos-time-${scope.from}-to-${scope.to}.csv`, body };
}

/** Extra sections for the client report (site numbers plug in here, SITE-*). */
type ClientNumbersSource = (
  siteId: Types.ObjectId,
  month: string,
) => Promise<{ label: string; value: string }[]>;
let clientNumbers: ClientNumbersSource = async () => [];
export function setClientNumbersSource(source: ClientNumbersSource): void {
  clientNumbers = source;
}

/** REP-06: one client site for one month. Owner, Admins, and the Lead of the site's department. */
export async function clientReport(actor: Actor, siteId: string, month: string): Promise<ClientReportView> {
  const site = await Site.findById(oid(siteId)).lean();
  if (!site) throw errors.notFound('This site');
  await insightScope(actor, { departmentId: site.departmentId.toString() });
  const first = `${month}-01` as LocalDay;
  const last = addDays(`${monthOf(addDays(first, 31))}-01` as LocalDay, -1);
  const settings = await getSettings();
  const [perPerson, done, numbers] = await Promise.all([
    TimeEntry.aggregate<{ _id: Types.ObjectId; minutes: number }>([
      { $match: { deletedAt: null, siteId: site._id, localDay: { $gte: first, $lte: last } } },
      { $group: { _id: '$userId', minutes: { $sum: '$minutes' } } },
      { $sort: { minutes: -1 } },
    ]),
    Task.find(
      { ...LIVE, siteId: site._id, status: 'done', doneAt: { $ne: null } },
      { code: 1, title: 1, doneAt: 1 },
    )
      .sort({ doneAt: 1 })
      .lean(),
    clientNumbers(site._id, month),
  ]);
  const doneInMonth = done
    .map((task) => ({
      id: task._id.toString(),
      code: task.code,
      title: task.title,
      doneDay: toLocalDay(task.doneAt as Date, settings.defaultTimeZone),
    }))
    .filter((task) => task.doneDay >= first && task.doneDay <= last);
  return {
    siteId,
    month,
    minutes: perPerson.reduce((total, row) => total + row.minutes, 0),
    byPerson: perPerson.map((row) => ({ userId: row._id.toString(), minutes: row.minutes })),
    done: doneInMonth,
    numbers,
  };
}
