import {
  addDays,
  toLocalDay,
  type NoteView,
  type SearchHit,
  type SopView,
  type TaskSummary,
  type TaskView,
  type TemplateView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { materialiseDueTemplates } from '../src/modules/library/library.service';
import { TaskTemplate } from '../src/modules/library/library.models';
import { Department } from '../src/modules/org/department.model';
import { Task } from '../src/modules/tasks/task.model';
import { signedInAs } from './helpers';

async function setup() {
  const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
  const lead = await signedInAs({ role: 'lead', departmentId: department._id });
  const member = await signedInAs({ role: 'member', departmentId: department._id });
  return { department, lead, member };
}

describe('SOPs (SOP-01–03)', () => {
  it('keeps versions of live SOPs, hides drafts from Members, and becomes a task', async () => {
    const { department, lead, member } = await setup();
    const steps = [
      { title: 'Pick keyword', required: true, estimateMinutes: 15 },
      { title: 'Write draft', estimateMinutes: 60 },
    ];
    const draft = (await lead.client.post('/sops', { title: 'Blog post SOP', category: 'Content', steps }))
      .body as SopView;
    expect((await member.client.get(`/sops/${draft.id}`)).status).toBe(404);
    expect((await member.client.post('/sops', { title: 'Mine' })).status).toBe(403);

    await lead.client.put(`/sops/${draft.id}`, {
      title: 'Blog post SOP',
      category: 'Content',
      steps,
      status: 'live',
    });
    const v2 = (
      await lead.client.put(`/sops/${draft.id}`, {
        title: 'Blog post SOP',
        category: 'Content',
        steps,
        status: 'live',
        body: 'Now with a body',
      })
    ).body as SopView;
    expect(v2.version).toBe(2);
    expect(v2.versions.map((row) => row.version)).toEqual([1]);
    expect(((await member.client.get(`/sops/${draft.id}/versions/1`)).body as { body: string }).body).toBe(
      '',
    );

    const task = (
      await member.client.post(`/sops/${draft.id}/use`, { departmentId: department._id.toString() })
    ).body as TaskSummary;
    const full = (await member.client.get(`/tasks/${task.id}`)).body as TaskView;
    expect(full.subtasks.map((subtask) => [subtask.title, subtask.required])).toEqual([
      ['Pick keyword', true],
      ['Write draft', false],
    ]);
    expect(full.estimateMinutes).toBe(75);
    expect(((await member.client.get(`/sops/${draft.id}`)).body as SopView).usedCount).toBe(1);

    const hits = (await member.client.get('/search?q=blog')).body as SearchHit[];
    expect(hits.map((hit) => hit.kind)).toContain('sop');
    expect((await lead.client.delete(`/sops/${draft.id}`)).status).toBe(403);
  });
});

describe('templates (TPL-01–03)', () => {
  it('creates recurring tasks exactly once per day, catching up missed days', async () => {
    const { department, lead, member } = await setup();
    const template = (
      await lead.client.post('/templates', {
        title: 'Daily stock check',
        departmentId: department._id.toString(),
        ownerId: member.user._id.toString(),
        recurrence: { kind: 'weekly', weekday: 3 },
        steps: [{ title: 'Count' }],
      })
    ).body as TemplateView;
    expect(template.nextRunDay).not.toBeNull();
    // Pretend the job has not run for three weeks.
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    await TaskTemplate.updateOne(
      { _id: template.id },
      { $set: { nextRunDay: addDays(template.nextRunDay ?? today, -21) } },
    );

    const [first, second] = await Promise.all([materialiseDueTemplates(), materialiseDueTemplates()]);
    const tasks = await Task.find({ templateId: template.id }).lean();
    expect(tasks.length).toBe(first + second);
    expect(new Set(tasks.map((task) => task.templateRunDay)).size).toBe(tasks.length);
    expect(tasks.length).toBeGreaterThanOrEqual(3);
    expect(await materialiseDueTemplates()).toBe(0);
    expect(((await TaskTemplate.findById(template.id).lean())?.nextRunDay ?? '') > today).toBe(true);

    const now = (await lead.client.post(`/templates/${template.id}/create-now`)).body as TaskSummary;
    expect(now.title).toBe('Daily stock check');
    expect(
      (
        await member.client.post('/templates', {
          title: 'Nope',
          departmentId: department._id.toString(),
          ownerId: member.user._id.toString(),
        })
      ).status,
    ).toBe(403);
  });
});

describe('notes (NOTE-01–02)', () => {
  it('filters notes, lets only the author edit, and turns lines into tasks', async () => {
    const { department, lead, member } = await setup();
    const note = (
      await member.client.post('/notes', {
        kind: 'meeting',
        title: 'Weekly sync',
        body: '- Fix footer\n- Call supplier',
        pinned: true,
      })
    ).body as NoteView;
    await lead.client.post('/notes', { kind: 'idea', title: 'New site idea' });
    expect(
      ((await lead.client.get('/notes?filter=meeting')).body as NoteView[]).map((item) => item.title),
    ).toEqual(['Weekly sync']);
    expect(
      ((await lead.client.get('/notes?filter=mine')).body as NoteView[]).map((item) => item.title),
    ).toEqual(['New site idea']);
    expect((await lead.client.put(`/notes/${note.id}`, { title: 'Hijack' })).status).toBe(403);
    expect((await member.client.post('/notes', { title: 'Bad link', url: 'http://x.test' })).status).toBe(
      400,
    );

    const made = await member.client.post(`/notes/${note.id}/tasks`, {
      lines: ['- Fix footer', '- Call supplier'],
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
    });
    expect(made.body).toEqual({ created: 2 });
    expect((await Task.find({ title: { $in: ['Fix footer', 'Call supplier'] } }).lean()).length).toBe(2);
  });
});
