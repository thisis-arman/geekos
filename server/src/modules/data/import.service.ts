/**
 * The one-time import of existing data (DATA-05), from a `geekos-import` v1 JSON file.
 * Run it with `npm run import -w server -- file.json` to see what would change, then again with
 * `--apply`. Rows that already exist are skipped, so a second run adds nothing.
 *
 * Everything goes through the normal services as the Owner, so the usual rules, codes and
 * activity log apply. Imported people get a random password nobody knows: the Owner sets a
 * temporary password for each from People when they are ready to start.
 */
import { randomBytes } from 'node:crypto';
import { type ImportFile, type ImportReport, importFileSchema } from '@geekos/shared';
import { type Types } from 'mongoose';
import { actorForUser } from '../../lib/actor';
import { Department } from '../org/department.model';
import { createDepartment, createSite } from '../org/org.service';
import { Site } from '../org/site.model';
import { createPerson } from '../people/people.service';
import { User } from '../people/user.model';
import { Task } from '../tasks/task.model';
import { createTask } from '../tasks/tasks.service';

type Section = keyof ImportReport['created'];

/** Checks the file; returns the problems in plain words. */
export function readImportFile(raw: unknown): { file: ImportFile | null; problems: string[] } {
  const parsed = importFileSchema.safeParse(raw);
  if (parsed.success) return { file: parsed.data, problems: [] };
  return {
    file: null,
    problems: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'file'}: ${issue.message}`),
  };
}

export async function importData(file: ImportFile, apply: boolean): Promise<ImportReport> {
  const report: ImportReport = {
    applied: apply,
    created: { departments: 0, people: 0, sites: 0, tasks: 0 },
    skipped: { departments: 0, people: 0, sites: 0, tasks: 0 },
    problems: [],
  };
  const count = (section: Section, created: boolean) =>
    created ? report.created[section]++ : report.skipped[section]++;

  const owner = await User.findOne({ role: 'owner', status: 'active' }).lean();
  if (!owner) {
    report.problems.push('Create the Owner first (npm run create-owner).');
    return report;
  }
  const actor = actorForUser(owner);

  // Departments by code. In a dry run, new ones get a placeholder id so later rows can refer to them.
  const departments = new Map<string, Types.ObjectId | null>();
  for (const row of await Department.find({}, { code: 1 }).lean()) departments.set(row.code, row._id);
  for (const row of file.departments) {
    if (departments.has(row.code)) {
      count('departments', false);
      continue;
    }
    departments.set(row.code, apply ? (await createDepartment(actor, row))._id : null);
    count('departments', true);
  }
  const department = (code: string | undefined, where: string): Types.ObjectId | null | undefined => {
    if (!code) return undefined;
    if (!departments.has(code)) report.problems.push(`${where}: no department with code ${code}`);
    return departments.get(code);
  };

  // People by email.
  const people = new Map<string, Types.ObjectId | null>();
  for (const row of await User.find({}, { email: 1 }).lean()) people.set(row.email, row._id);
  for (const row of file.people) {
    if (people.has(row.email)) {
      count('people', false);
      continue;
    }
    const departmentId = department(row.departmentCode, `Person ${row.email}`);
    if (row.departmentCode && departmentId === undefined) continue;
    if (apply) {
      const { departmentCode: _code, ...fields } = row;
      const person = await createPerson(actor, {
        ...fields,
        departmentId: departmentId?.toString() ?? null,
        temporaryPassword: `${randomBytes(18).toString('base64url')}A1!`,
      });
      people.set(row.email, person._id);
    } else people.set(row.email, null);
    count('people', true);
  }
  const person = (email: string | undefined, where: string): Types.ObjectId | null | undefined => {
    if (!email) return undefined;
    if (!people.has(email)) report.problems.push(`${where}: nobody with email ${email}`);
    return people.get(email);
  };

  // Sites by domain.
  const domains = new Set((await Site.find({}, { domain: 1 }).lean()).map((row) => row.domain));
  for (const row of file.sites) {
    const domain = row.domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (domains.has(domain)) {
      count('sites', false);
      continue;
    }
    const departmentId = department(row.departmentCode, `Site ${domain}`);
    const ownerId = person(row.ownerEmail, `Site ${domain}`);
    if (departmentId === undefined || (row.ownerEmail && ownerId === undefined)) continue;
    if (apply && departmentId)
      await createSite(actor, {
        domain,
        departmentId: departmentId.toString(),
        ownerId: ownerId?.toString() ?? null,
        isClient: row.isClient,
        clientName: row.clientName ?? null,
        active: true,
      });
    domains.add(domain);
    count('sites', true);
  }

  // Tasks by title + department + due day.
  for (const row of file.tasks) {
    const where = `Task "${row.title}"`;
    const departmentId = department(row.departmentCode, where);
    const ownerId = person(row.ownerEmail, where);
    const reviewerId = person(row.reviewerEmail, where);
    if (
      departmentId === undefined ||
      ownerId === undefined ||
      (row.reviewerEmail && reviewerId === undefined)
    )
      continue;
    const exists =
      departmentId && (await Task.exists({ title: row.title, departmentId, dueDay: row.dueDay ?? null }));
    if (exists) {
      count('tasks', false);
      continue;
    }
    if (apply && departmentId && ownerId) {
      const task = await createTask(actor, {
        title: row.title,
        description: row.description ?? null,
        departmentId: departmentId.toString(),
        ownerId: ownerId.toString(),
        reviewerId: reviewerId?.toString() ?? null,
        dueDay: row.dueDay ?? null,
        estimateMinutes: row.estimateMinutes ?? null,
        priority: 'normal',
        links: [],
        subtasks: [],
      });
      if (row.done) await Task.updateOne({ _id: task._id }, { $set: { status: 'done', doneAt: new Date() } });
    }
    count('tasks', true);
  }
  return report;
}
