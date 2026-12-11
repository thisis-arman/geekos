/** Turns domain events into notifications. Each listener says who hears about what. */
import { on } from '../../lib/events';
import { notify } from './notifications.service';

const taskLink = (taskId: { toString(): string }) => `/tasks/${taskId.toString()}`;

export function registerNotificationListeners(): void {
  on('task.assigned', (event) =>
    notify({
      userIds: [event.ownerId],
      type: 'task_assigned',
      title: `${event.actorName} gave you ${event.code}`,
      body: event.title,
      link: taskLink(event.taskId),
      actorId: event.actorId,
    }).then(() => undefined),
  );
  on('task.review_requested', async (event) => {
    if (!event.reviewerId || event.reviewerId.equals(event.actorId)) return;
    await notify({
      userIds: [event.reviewerId],
      type: 'task_review_requested',
      title: `${event.code} is waiting for your review`,
      body: `${event.actorName}: ${event.title}`,
      link: '/review',
      actorId: event.actorId,
    });
  });
  on('task.reviewed', async (event) => {
    const approved = event.decision === 'approved';
    await notify({
      userIds: [event.ownerId],
      type: approved ? 'task_approved' : 'task_sent_back',
      title: approved
        ? `${event.actorName} approved ${event.code}`
        : `${event.actorName} sent ${event.code} back`,
      body: approved ? event.title : (event.note ?? event.title),
      link: taskLink(event.taskId),
      actorId: event.actorId,
    });
  });
  on('comment.mentioned', async (event) => {
    await notify({
      userIds: event.mentionedIds,
      type: 'mentioned',
      title: `${event.actorName} mentioned you on ${event.code}`,
      body: event.excerpt,
      link: taskLink(event.taskId),
      actorId: event.actorId,
    });
  });
  on('timer.auto_stopped', async (event) => {
    await notify({
      userIds: [event.userId],
      type: 'timer_auto_stopped',
      title: 'Your timer was stopped for you',
      body: `It ran past ${event.reason === 'cap' ? 'the daily limit' : 'the end of the day'}. Check the time on My time.`,
      link: '/time',
    });
  });
}
