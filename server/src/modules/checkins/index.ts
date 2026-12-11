/** Check-ins module: feeds the streak on My Day and sends the daily reminder (CHK-03, CHK-04). */
import { setCheckinStreakSource } from '../day';
import { registerJob } from '../jobs';
import { notify } from '../notifications';
import { User } from '../people/user.model';
import { checkinReminderTargets, streakFor } from './checkins.service';

setCheckinStreakSource(async (actor, day) => {
  const user = await User.findById(actor._id, { workDays: 1, holidayGroups: 1 }).lean();
  return user ? streakFor(user, day) : null;
});

registerJob('checkin-reminders', async () => {
  let sent = 0;
  for (const target of await checkinReminderTargets()) {
    sent += await notify({
      userIds: [target.userId],
      type: 'checkin_reminder',
      title: 'Time for your check-in',
      body: 'Two minutes: what you did, what you will do, anything blocking you.',
      link: '/checkin',
      dedupeKey: `checkin:${target.day}`,
    });
  }
  return { sent };
});

export { attendanceRouter, checkinsRouter } from './checkins.routes';
export { Checkin } from './checkin.model';
