import {
  addMonths,
  monthOf,
  toLocalDay,
  type OneOnOneView,
  type PersonProfile,
  type ScorecardView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Checkin } from '../src/modules/checkins/checkin.model';
import { Department } from '../src/modules/org/department.model';
import { Task } from '../src/modules/tasks/task.model';
import { signedInAs } from './helpers';

const thisMonth = () => monthOf(toLocalDay(new Date(), 'Asia/Dhaka'));

async function team() {
  const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
  const admin = await signedInAs({ role: 'admin' });
  const lead = await signedInAs({ role: 'lead', departmentId: department._id });
  const member = await signedInAs({
    role: 'member',
    departmentId: department._id,
    workDays: [0, 1, 2, 3, 4, 5, 6],
  });
  const outsider = await signedInAs({ role: 'member' });
  return { department, admin, lead, member, outsider };
}

describe('scorecards (GOAL-01–02)', () => {
  it('lets Leads set their members’ measures, copies last month, and hides it from others', async () => {
    const { lead, member, outsider } = await team();
    const id = member.user._id.toString();
    const last = addMonths(thisMonth(), -1);
    const saved = (
      await lead.client.put(`/scorecards/${id}/${last}`, {
        measures: [
          { name: 'Articles', target: '8', actual: '9', status: 'on_track' },
          { name: 'Backlinks', target: '20', actual: '12', status: 'off_track' },
        ],
      })
    ).body as ScorecardView;
    expect(saved.measures.map((measure) => measure.name)).toEqual(['Articles', 'Backlinks']);

    const copied = (await lead.client.post(`/scorecards/${id}/${thisMonth()}/copy-previous`))
      .body as ScorecardView;
    expect(copied.measures.map((measure) => [measure.name, measure.actual])).toEqual([
      ['Articles', null],
      ['Backlinks', null],
    ]);
    expect(copied.history.at(-2)).toEqual({ period: last, onTrack: 1, total: 2 });
    expect((await lead.client.post(`/scorecards/${id}/${thisMonth()}/copy-previous`)).status).toBe(409);

    expect(
      ((await member.client.get(`/scorecards/${id}/${thisMonth()}`)).body as ScorecardView).canEdit,
    ).toBe(false);
    expect((await member.client.put(`/scorecards/${id}/${thisMonth()}`, { measures: [] })).status).toBe(403);
    expect((await outsider.client.get(`/scorecards/${id}/${thisMonth()}`)).status).toBe(404);
    expect(
      (await lead.client.put(`/scorecards/${lead.user._id.toString()}/${thisMonth()}`, { measures: [] }))
        .status,
    ).toBe(403);
  });
});

describe('1:1 notes (ONE-01–02)', () => {
  it('are written by Admins, read by the person, and actions become tasks', async () => {
    const { admin, lead, member } = await team();
    const id = member.user._id.toString();
    const note = (
      await admin.client.post('/one-on-ones', {
        userId: id,
        metOnDay: toLocalDay(new Date(), 'Asia/Dhaka'),
        goingWell: 'Fast writing',
        actions: [{ text: 'Learn schema markup' }],
      })
    ).body as OneOnOneView;
    expect((await lead.client.post('/one-on-ones', { userId: id, metOnDay: '2026-01-01' })).status).toBe(403);
    expect((await lead.client.get(`/one-on-ones?userId=${id}`)).status).toBe(404);
    expect(
      ((await member.client.get(`/one-on-ones?userId=${id}`)).body as OneOnOneView[]).map(
        (row) => row.goingWell,
      ),
    ).toEqual(['Fast writing']);

    const withTask = (await admin.client.post(`/one-on-ones/${note.id}/actions/0/task`)).body as OneOnOneView;
    const taskId = withTask.actions[0]?.taskId;
    expect(taskId).toBeTruthy();
    expect((await Task.findById(taskId).lean())?.ownerId.toString()).toBe(id);
  });
});

describe('person profile and badges (PPL-02, BDG-01)', () => {
  it('shows work numbers and earns the streak and on-time badges', async () => {
    const { lead, member } = await team();
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    for (let back = 0; back < 6; back += 1) {
      const day = new Date(Date.now() - back * 86_400_000);
      await Checkin.create({
        userId: member.user._id,
        day: toLocalDay(day, 'Asia/Dhaka'),
        todayText: 'x',
        submittedAt: day,
      });
    }
    for (let index = 0; index < 4; index += 1) {
      await Task.create({
        code: `VG-${index + 1}`,
        title: `Done ${index}`,
        departmentId: member.user.departmentId ?? undefined,
        ownerId: member.user._id,
        createdById: member.user._id,
        status: 'done',
        doneAt: new Date(),
        dueDay: today,
        firstDueDay: today,
      });
    }
    const profile = (await lead.client.get(`/people/${member.user._id.toString()}/profile`))
      .body as PersonProfile;
    expect(profile.onTimePct).toBe(100);
    expect(profile.checkinStreak).toBeGreaterThanOrEqual(5);
    expect(profile.badges.map((badge) => badge.key).sort()).toEqual(['on_time', 'streak']);
    expect(profile.doneThisMonth).toBe(4);
    expect(profile.canSeeOneOnOnes).toBe(false);
    expect(profile.canEditScorecard).toBe(true);
  });
});
