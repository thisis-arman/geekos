import {
  addDays,
  dayOfWeek,
  toLocalDay,
  type AttendanceView,
  type LeaveBalance,
  type LeaveView,
  type NotificationPage,
  type ReviewItem,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Holiday } from '../src/modules/org/holiday.model';
import { Leave } from '../src/modules/leave/leave.model';
import { signedInAs } from './helpers';

const today = () => toLocalDay(new Date(), 'Asia/Dhaka');
/** The next day (after `from`) that falls on the given weekday. */
function next(from: string, weekday: number): string {
  let day = addDays(from, 1);
  while (dayOfWeek(day) !== weekday) day = addDays(day, 1);
  return day;
}

describe('leave (LEAVE-01–05)', () => {
  it('counts working days, goes to the Owner/Admin inbox, and is decided once', async () => {
    const admin = await signedInAs({ role: 'admin' });
    const member = await signedInAs({ role: 'member', workDays: [0, 1, 2, 3, 4], annualLeaveDays: 12 });
    const sunday = next(today(), 0);
    await Holiday.create({ day: addDays(sunday, 1), name: 'Holiday', scope: 'all' });
    // Sun–Sat: 5 work days, minus the Monday holiday = 4.
    const created = await member.client.post('/leave', {
      startDay: sunday,
      endDay: addDays(sunday, 6),
      kind: 'annual',
      note: 'Family trip',
    });
    expect(created.status).toBe(201);
    const leave = created.body as LeaveView;
    expect([leave.workingDays, leave.status, leave.canCancel, leave.canDecide]).toEqual([
      4,
      'pending',
      true,
      false,
    ]);

    const inbox = (await admin.client.get('/review')).body as ReviewItem[];
    expect(inbox.map((item) => item.kind)).toEqual(['leave']);
    expect(((await admin.client.get('/notifications')).body as NotificationPage).items[0]?.type).toBe(
      'leave_requested',
    );

    expect((await member.client.post(`/leave/${leave.id}/decision`, { decision: 'approve' })).status).toBe(
      403,
    );
    const approved = (await admin.client.post(`/leave/${leave.id}/decision`, { decision: 'approve' }))
      .body as LeaveView;
    expect(approved.status).toBe('approved');
    expect((await admin.client.post(`/leave/${leave.id}/decision`, { decision: 'decline' })).status).toBe(
      403,
    );

    const balance = (await member.client.get('/leave/balance')).body as LeaveBalance;
    if (
      sunday.startsWith(String(new Date().getFullYear())) &&
      addDays(sunday, 6).startsWith(String(new Date().getFullYear()))
    )
      expect(balance.used).toBe(4);
    expect(balance.allowance).toBe(12 + 5); // nothing used last year, 5 days carried over by default

    expect(
      (
        await member.client.post('/leave', {
          startDay: addDays(sunday, 2),
          endDay: addDays(sunday, 2),
          kind: 'sick',
        })
      ).status,
    ).toBe(409);
    expect((await member.client.delete(`/leave/${leave.id}`)).status).toBe(403); // approved: only Admin can remove
  });

  it('lets Admins book for others (approved at once); leave shows on the attendance grid', async () => {
    const admin = await signedInAs({ role: 'admin' });
    const member = await signedInAs({ role: 'member', workDays: [0, 1, 2, 3, 4, 5, 6] });
    const start = addDays(today(), -10);
    const booked = (
      await admin.client.post('/leave', {
        startDay: start,
        endDay: start,
        kind: 'sick',
        userId: member.user._id.toString(),
      })
    ).body as LeaveView;
    expect(booked.status).toBe('approved');
    expect(
      (
        await member.client.post('/leave', {
          startDay: start,
          endDay: start,
          kind: 'sick',
          userId: admin.user._id.toString(),
        })
      ).status,
    ).toBe(403);

    const grid = (await member.client.get(`/attendance?weekStart=${start}`)).body as AttendanceView;
    expect(grid.rows[0]?.days[0]?.kind).toBe('leave');
    expect(grid.rows[0]?.days[0]?.missing).toBe(false);
  });

  it('lets people cancel their own pending request and hides others’ pending requests', async () => {
    const member = await signedInAs({ role: 'member', workDays: [0, 1, 2, 3, 4, 5, 6] });
    const other = await signedInAs({ role: 'member' });
    const leave = (
      await member.client.post('/leave', {
        startDay: addDays(today(), 3),
        endDay: addDays(today(), 3),
        kind: 'other',
      })
    ).body as LeaveView;
    expect(((await other.client.get('/leave')).body as LeaveView[]).length).toBe(0);
    expect((await other.client.delete(`/leave/${leave.id}`)).status).toBe(404);
    expect((await member.client.delete(`/leave/${leave.id}`)).status).toBe(204);
    expect((await Leave.findById(leave.id).lean())?.status).toBe('cancelled');
  });
});
