import { type NotificationType } from '../constants/notifications';

export interface NotificationView {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Where clicking the notification goes, e.g. "/tasks/…". */
  link: string | null;
  actorId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationPage {
  items: NotificationView[];
  unread: number;
  nextCursor: string | null;
}

/** One hit in the command bar (PLUS-03). Other modules add kinds (SOPs, notes, leads). */
export interface SearchHit {
  kind: 'task' | 'person' | 'site' | 'sop' | 'note' | 'lead';
  id: string;
  title: string;
  subtitle: string;
  link: string;
}
