import { addDays, toLocalDay, type NotificationPage, type SearchHit, type TaskView } from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { setMailSender } from '../src/lib/mailer';
import { notifyOverdueTasks } from '../src/modules/notifications/overdue.job';
import { Department } from '../src/modules/org/department.model';
import { User } from '../src/modules/people/user.model';
import { signedInAs } from './helpers';

async function team() {
  const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
  const lead = await signedInAs({ role: 'lead', departmentId: department._id, timeZone: 'Asia/Dhaka' });
  const member = await signedInAs({ role: 'member', departmentId: department._id, timeZone: 'Asia/Dhaka' });
  return { department, lead, member };
}

const inbox = async (client: Awaited<ReturnType<typeof signedInAs>>['client']) =>
  (await client.get('/notifications')).body as NotificationPage;

describe('notifications (PLUS-01)', () => {
  it('tells people about assignments, reviews, decisions and mentions', async () => {
    const { department, lead, member } = await team();
    const task = (
      await lead.client.post('/tasks', {
        title: 'Write the guide',
        departmentId: department._id.toString(),
        ownerId: member.user._id.toString(),
        reviewerId: lead.user._id.toString(),
      })
    ).body as TaskView;
    await member.client.post(`/tasks/${task.id}/actions`, { action: 'complete' });
    await member.client.post(`/tasks/${task.id}/comments`, {
      body: 'Ready',
      mentionIds: [lead.user._id.toString()],
    });
    await lead.client.post(`/tasks/${task.id}/actions`, { action: 'send_back', note: 'Add pictures' });

    expect((await inbox(member.client)).items.map((item) => item.type)).toEqual([
      'task_sent_back',
      'task_assigned',
    ]);
    const leadInbox = await inbox(lead.client);
    expect(leadInbox.items.map((item) => item.type)).toEqual(['mentioned', 'task_review_requested']);
    expect(leadInbox.unread).toBe(2);

    await lead.client.post('/notifications/read', {});
    expect((await lead.client.get('/notifications/unread-count')).body).toEqual({ unread: 0 });
  });

  it('respects channel choices: email when asked, nothing unread when the app channel is off', async () => {
    const { department, lead, member } = await team();
    const sent: string[] = [];
    setMailSender({
      sendMail: async (message) => {
        sent.push(`${message.to}:${message.subject}`);
      },
    });
    await User.updateOne(
      { _id: member.user._id },
      { $set: { 'notificationPrefs.task_assigned': { inApp: false, email: true, push: false } } },
    );
    await lead.client.post('/tasks', {
      title: 'Quiet task',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
    });
    setMailSender(null);
    expect(sent).toEqual([`${member.user.email}:${lead.user.name} gave you VG-1`]);
    expect((await inbox(member.client)).unread).toBe(0);
  });

  it('reminds owners about overdue tasks once per due date', async () => {
    const { department, member } = await team();
    const yesterday = addDays(toLocalDay(new Date(), 'Asia/Dhaka'), -1);
    await member.client.post('/tasks', {
      title: 'Late one',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
      dueDay: yesterday,
    });
    expect(await notifyOverdueTasks()).toBe(1);
    expect(await notifyOverdueTasks()).toBe(0);
  });
});

describe('search (PLUS-03)', () => {
  it('finds visible tasks, people and sites; hides tasks the person may not see', async () => {
    const { department, lead, member } = await team();
    const outsider = await signedInAs({ role: 'member', name: 'Rafi Outsider' });
    await lead.client.post('/tasks', {
      title: 'Homepage rewrite',
      departmentId: department._id.toString(),
      ownerId: lead.user._id.toString(),
    });
    const hits = (await outsider.client.get('/search?q=home')).body as SearchHit[];
    expect(hits.filter((hit) => hit.kind === 'task')).toEqual([]);
    const own = (await lead.client.get('/search?q=home')).body as SearchHit[];
    expect(own.map((hit) => hit.title)).toContain('Homepage rewrite');
    const people = (await member.client.get('/search?q=rafi')).body as SearchHit[];
    expect(people.map((hit) => hit.kind)).toEqual(['person']);
    expect((await member.client.get('/search?q=(')).status).toBe(200);
  });
});
