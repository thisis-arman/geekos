/** Every kind of notification; each person chooses in-app, email or push per kind (PLUS-01). */
export const NOTIFICATION_TYPES = [
  'task_assigned',
  'task_review_requested',
  'task_approved',
  'task_sent_back',
  'mentioned',
  'leave_requested',
  'leave_decided',
  'task_overdue',
  'timer_auto_stopped',
  'site_numbers_missing',
  'checkin_reminder',
  'lead_follow_up',
  'digest',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_CHANNELS = ['inApp', 'email', 'push'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

/** What a person gets before they change anything on their account page. */
export const DEFAULT_CHANNELS: Record<NotificationType, Record<NotificationChannel, boolean>> = {
  task_assigned: { inApp: true, email: false, push: true },
  task_review_requested: { inApp: true, email: true, push: true },
  task_approved: { inApp: true, email: false, push: false },
  task_sent_back: { inApp: true, email: true, push: true },
  mentioned: { inApp: true, email: false, push: true },
  leave_requested: { inApp: true, email: true, push: true },
  leave_decided: { inApp: true, email: true, push: true },
  task_overdue: { inApp: true, email: false, push: false },
  timer_auto_stopped: { inApp: true, email: false, push: false },
  site_numbers_missing: { inApp: true, email: false, push: false },
  checkin_reminder: { inApp: true, email: false, push: true },
  lead_follow_up: { inApp: true, email: false, push: true },
  digest: { inApp: false, email: true, push: false },
};

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  task_assigned: 'A task is given to me',
  task_review_requested: 'Work is waiting for my review',
  task_approved: 'My work is approved',
  task_sent_back: 'My work is sent back',
  mentioned: 'Someone mentions me',
  leave_requested: 'Someone asks for leave',
  leave_decided: 'My leave is decided',
  task_overdue: 'My task is overdue',
  timer_auto_stopped: 'My timer was stopped for me',
  site_numbers_missing: "A site's numbers are missing",
  checkin_reminder: 'Check-in reminder',
  lead_follow_up: 'A lead needs a follow-up',
  digest: 'Morning summary email',
};
