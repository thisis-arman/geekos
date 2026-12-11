/**
 * Time module: timers and time entries. On load it plugs into the tasks and people modules:
 * a closed task stops its timers, a deactivated person's timer stops, and the task page
 * shows logged minutes.
 */
import { onUserDeactivated } from '../people';
import { onTaskClosed, setLoggedMinutesSource } from '../tasks';
import { registerJob } from '../jobs';
import { minutesOnTask, stopForgottenTimers, stopTimersOnTask, stopTimerOfUser } from './time.service';

onTaskClosed(async (task) => stopTimersOnTask(task._id));
onUserDeactivated(stopTimerOfUser);
setLoggedMinutesSource(minutesOnTask);
registerJob('stop-forgotten-timers', async () => ({ stopped: await stopForgottenTimers() }));

export { timeEntriesRouter, timerRouter } from './time.routes';
export { TimeEntry, type TimeEntryDoc } from './timeEntry.model';
export { Timer, type TimerDoc } from './timer.model';
