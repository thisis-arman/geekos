import { type CommentView, type ReviewItem, type TaskView } from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { on } from '../src/lib/events';
import { Department } from '../src/modules/org/department.model';
import { Task } from '../src/modules/tasks/task.model';
import { signedInAs } from './helpers';

async function reviewSetup() {
  const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
  const lead = await signedInAs({ role: 'lead', departmentId: department._id });
  const member = await signedInAs({ role: 'member', departmentId: department._id });
  const task = (
    await member.client.post('/tasks', {
      title: 'Blog post',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
      reviewerId: lead.user._id.toString(),
    })
  ).body as TaskView;
  await member.client.post(`/tasks/${task.id}/actions`, { action: 'complete' });
  return { department, lead, member, task };
}

describe('"Needs your call" (REV-01–04)', () => {
  it('lists work waiting for the reviewer, oldest first, flagging items over 24 hours', async () => {
    const { lead, member, task } = await reviewSetup();
    expect((await member.client.get('/review')).body).toEqual([]);
    let inbox = (await lead.client.get('/review')).body as ReviewItem[];
    expect(inbox.map((item) => [item.kind === 'task' ? item.task.id : null, item.overdue])).toEqual([
      [task.id, false],
    ]);

    await Task.updateOne(
      { _id: task.id },
      { $set: { reviewRequestedAt: new Date(Date.now() - 25 * 3_600_000) } },
    );
    inbox = (await lead.client.get('/review')).body as ReviewItem[];
    expect(inbox[0]?.overdue).toBe(true);
  });

  it('adds the send-back note to the task and tells the owner', async () => {
    const { lead, task, member } = await reviewSetup();
    const heard: string[] = [];
    on('task.reviewed', (event) => {
      heard.push(`${event.decision}:${event.ownerId.toString()}`);
    });
    const sent = await lead.client.post(`/tasks/${task.id}/actions`, {
      action: 'send_back',
      note: 'Add two sources',
    });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    const comments = (await member.client.get(`/tasks/${task.id}/comments`)).body as CommentView[];
    expect(comments.map((comment) => comment.body)).toEqual(['Sent back: Add two sources']);
    expect(heard).toContain(`sent_back:${member.user._id.toString()}`);
  });
});

describe('comments (TASK-09)', () => {
  it('stores mentions of active people, marks edits, and lets only the author edit', async () => {
    const { lead, member, task } = await reviewSetup();
    const mentioned: string[] = [];
    on('comment.mentioned', (event) => {
      mentioned.push(...event.mentionedIds.map(String));
    });
    const created = (
      await member.client.post(`/tasks/${task.id}/comments`, {
        body: '@Lead can you check?',
        mentionIds: [lead.user._id.toString(), '0123456789abcdef01234567'],
      })
    ).body as CommentView;
    expect(created.mentionIds).toEqual([lead.user._id.toString()]);
    expect(mentioned).toContain(lead.user._id.toString());

    expect((await lead.client.patch(`/comments/${created.id}`, { body: 'Hijacked' })).status).toBe(403);
    const edited = (await member.client.patch(`/comments/${created.id}`, { body: 'Can you check, please?' }))
      .body as CommentView;
    expect(edited.editedAt).not.toBeNull();

    const outsider = await signedInAs({ role: 'member' });
    expect((await outsider.client.get(`/tasks/${task.id}/comments`)).status).toBe(404);
  });
});
