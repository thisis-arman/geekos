/**
 * Fills a LOCAL database with the AdGeek team, departments and sites so the app can be tried
 * out. Refuses to run against anything but a local database. Passwords are random and written
 * to <repo>/.data/dev-credentials.txt (git-ignored), never printed.
 *
 *   npm run db:local          (in another terminal)
 *   npm run seed:dev -w server
 */
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose, { type Types } from 'mongoose';
import { connectDatabase } from '../src/config/db';
import { env } from '../src/config/env';
import { hashPassword } from '../src/modules/auth/passwords';
import { Department } from '../src/modules/org/department.model';
import { Site } from '../src/modules/org/site.model';
import { User } from '../src/modules/people/user.model';

const uri = env().MONGODB_URI;
const host = new URL(uri.replace(/^mongodb(\+srv)?:/, 'http:')).hostname;
if (!['127.0.0.1', 'localhost'].includes(host)) {
  console.error(`Refusing to seed ${host}: this script only runs against a local database.`);
  process.exit(1);
}

await connectDatabase(uri);
if (await User.exists({})) {
  console.error('The database already has people. Drop it first if you want a fresh seed.');
  process.exit(1);
}

const departments = await Department.insertMany([
  { name: 'VapeGeek', code: 'VG', color: '#7c5cff', order: 1 },
  { name: 'HomeCore', code: 'HC', color: '#1f9d6b', order: 2 },
  { name: 'HomeGeek', code: 'HG', color: '#d48a12', order: 3 },
  { name: 'AudioGeek', code: 'AG', color: '#0e8aa0', order: 4 },
  { name: 'Internal', code: 'IN', color: '#9aa0ae', order: 5 },
]);
const byCode = Object.fromEntries(departments.map((department) => [department.code, department._id]));

const team = [
  {
    name: 'Forkan Ramim',
    email: 'forkan@geekos.local',
    role: 'owner',
    title: 'Founder',
    departmentId: byCode.IN,
    timeZone: 'Asia/Dubai',
  },
  {
    name: 'Kazi Tasif',
    email: 'tasif@geekos.local',
    role: 'admin',
    title: 'Operations',
    departmentId: byCode.IN,
    timeZone: 'Asia/Dubai',
  },
  {
    name: 'Arman Hossen',
    email: 'arman@geekos.local',
    role: 'lead',
    title: 'SEO Lead',
    departmentId: byCode.VG,
    timeZone: 'Asia/Dhaka',
  },
  {
    name: 'Fuad Sazid',
    email: 'fuad@geekos.local',
    role: 'lead',
    title: 'Growth Lead',
    departmentId: byCode.HC,
    timeZone: 'Asia/Dhaka',
  },
  {
    name: 'Irfan Uddin',
    email: 'irfan@geekos.local',
    role: 'member',
    title: 'Content and CS',
    departmentId: byCode.VG,
    timeZone: 'Asia/Dhaka',
  },
] as const;

const lines = ['GeekOS local development accounts (local database only; never reuse these anywhere).', ''];
const people: { _id: Types.ObjectId; departmentId?: Types.ObjectId | null }[] = [];
for (const person of team) {
  const password = randomBytes(9).toString('base64url');
  people.push(
    await User.create({
      ...person,
      passwordHash: await hashPassword(password),
      holidayGroups: person.timeZone === 'Asia/Dhaka' ? ['bangladesh'] : ['uae'],
      workDays: [0, 1, 2, 3, 4, 6],
    }),
  );
  lines.push(`${person.role.padEnd(7)} ${person.email.padEnd(24)} ${password}`);
}
const owner = (code: string) =>
  people.find((person) => String(person.departmentId) === String(byCode[code]))?._id ?? null;

await Department.updateOne({ code: 'VG' }, { leadId: people[2]?._id });
await Department.updateOne({ code: 'HC' }, { leadId: people[3]?._id });
await Site.insertMany([
  { domain: 'vapegeek.ae', departmentId: byCode.VG, ownerId: owner('VG') },
  { domain: 'dubaivapehub.com', departmentId: byCode.VG, ownerId: people[4]?._id },
  { domain: 'homecore.ae', departmentId: byCode.HC, ownerId: owner('HC') },
  { domain: 'homegeek.ae', departmentId: byCode.HG, isClient: true, clientName: 'HomeGeek' },
  { domain: 'audiogeek.ae', departmentId: byCode.AG },
]);

const credentialsFile = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../.data/dev-credentials.txt',
);
writeFileSync(credentialsFile, `${lines.join('\n')}\n`);
console.log(`Seeded ${team.length} people, ${departments.length} departments and 5 sites.`);
console.log(`Sign-in details: ${credentialsFile}`);
await mongoose.disconnect();
