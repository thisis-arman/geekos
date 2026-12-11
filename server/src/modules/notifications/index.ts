/** Notifications module: listens to domain events and runs the overdue reminder job. */
import { registerJob } from '../jobs';
import { registerNotificationListeners } from './notifications.listeners';
import { notifyOverdueTasks } from './overdue.job';

registerNotificationListeners();
registerJob('notify-overdue-tasks', async () => ({ sent: await notifyOverdueTasks() }));

export { notificationsRouter } from './notifications.routes';
export { notify, setPushSender, wants } from './notifications.service';
export { Notification } from './notification.model';
