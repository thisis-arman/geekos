import { addDays, toLocalDay } from '@geekos/shared';
import { type Types } from 'mongoose';
import { afterEach, describe, expect, it } from 'vitest';
import { setMailSender, type MailMessage } from '../src/lib/mailer';
import { sendDigests } from '../src/modules/digests/digests.service';
import { Department } from '../src/modules/org/department.model';
import { Settings } from '../src/modules/org/settings.model';
import { clearSettingsCache } from '../src/modules/org/settings.service';
import { User } from '../src/modules/people/user.model';
import { Task } from '../src/modules/tasks/task.model';
import { TimeEntry } from '../src/modules/time/timeEntry.model';
import { signedInAs } from './helpers';

afterEach(() => setMailSender(null));

describe('email digests (PLUS-05)', () => {
  it('sends the Owner summary and each person their day plan, once a day, honouring opt-outs', async () => {
    const seo = await Department.create({ name: 'SEO', code: 'SEO', color: '#000000' });
    const owner = await signedInAs({ role: 'owner' });
    const writer = await signedInAs({
      role: 'member',
      departmentId: seo._id,
      workDays: [0, 1, 2, 3, 4, 5, 6],
    });
    const idle = await signedInAs({ role: 'member', departmentId: seo._id, workDays: [0, 1, 2, 3, 4, 5, 6] });
    const optedOut = await signedInAs({
      role: 'member',
      departmentId: seo._id,
      workDays: [0, 1, 2, 3, 4, 5, 6],
    });
    await User.updateOne(
      { _id: optedOut.user._id },
      { $set: { 'notificationPrefs.digest': { inApp: false, email: false, push: false } } },
    );
    await Settings.updateOne({}, { $set: { digestTime: '00:00' } }, { upsert: true });
    clearSettingsCache();

    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const make = (code: string, ownerId: Types.ObjectId, dueDay: string) =>
      Task.create({
        code,
        title: `Task ${code}`,
        departmentId: seo._id,
        ownerId,
        createdById: owner.user._id,
        dueDay,
        firstDueDay: dueDay,
      });
    const late = await make('SEO-1', writer.user._id, addDays(today, -2));
    await make('SEO-2', writer.user._id, today);
    await make('SEO-3', optedOut.user._id, today);
    await TimeEntry.create({
      userId: writer.user._id,
      taskId: late._id,
      departmentId: seo._id,
      minutes: 90,
      source: 'manual',
      localDay: addDays(today, -1),
      lockedAt: new Date(),
    });

    const sent: MailMessage[] = [];
    setMailSender({ sendMail: async (mail) => sent.push(mail) });
    await sendDigests();
    const to = (user: { email: string }) => sent.filter((mail) => mail.to === user.email);
    const ownerMail = to(owner.user).find((mail) => mail.subject.includes('morning'));
    expect(ownerMail?.text).toContain('1.5 h');
    expect(ownerMail?.text).toContain('SEO-1');
    expect(to(writer.user)[0]?.text).toMatch(/Due today:[\s\S]*SEO-2[\s\S]*Overdue:[\s\S]*SEO-1/);
    expect(to(idle.user)).toHaveLength(0);
    expect(to(optedOut.user)).toHaveLength(0);

    const before = sent.length;
    await sendDigests();
    expect(sent.length).toBe(before);
  });
});
