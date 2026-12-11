/**
 * Leave module: plugs approved leave into the work calendar, pending requests into
 * "Needs your call", and requests and decisions into notifications.
 */
import { on } from '../../lib/events';
import { notify } from '../notifications';
import { setLeaveSource } from '../org';
import { User } from '../people/user.model';
import { addReviewSource } from '../tasks';
import { approvedLeaveDays, pendingForDecision, toLeaveView } from './leave.service';

const DAY_MS = 24 * 3_600_000;

setLeaveSource(approvedLeaveDays);

addReviewSource(async (actor) =>
  (await pendingForDecision(actor)).map((leave) => ({
    kind: 'leave' as const,
    leave: toLeaveView(actor, leave),
    waitingSince: leave.createdAt.toISOString(),
    overdue: Date.now() - leave.createdAt.getTime() > DAY_MS,
  })),
);

on('leave.requested', async (event) => {
  const deciders = await User.find(
    { status: 'active', role: { $in: ['owner', 'admin'] }, _id: { $ne: event.userId } },
    { _id: 1 },
  ).lean();
  await notify({
    userIds: deciders.map((person) => person._id),
    type: 'leave_requested',
    title: `${event.userName} asks for leave`,
    body: `${event.startDay} – ${event.endDay} · ${event.workingDays} working day${event.workingDays === 1 ? '' : 's'}`,
    link: '/review',
  });
});

on('leave.decided', async (event) => {
  await notify({
    userIds: [event.userId],
    type: 'leave_decided',
    title: `${event.actorName} ${event.decision} your leave`,
    body: event.note ?? `${event.startDay} – ${event.endDay}`,
    link: '/leave',
    actorId: event.actorId,
  });
});

export { leaveRouter } from './leave.routes';
export { Leave } from './leave.model';
