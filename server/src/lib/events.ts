/**
 * In-process domain events. A module announces what happened ("task.sent_back"); other
 * modules (notifications, digests) listen, so the task module does not depend on them.
 * Listeners run after the change is saved; a failing listener is logged, never thrown back.
 */
import { type Types } from 'mongoose';
import { logger } from './logger';

export interface DomainEvents {
  'task.reviewed': {
    taskId: Types.ObjectId;
    code: string;
    title: string;
    ownerId: Types.ObjectId;
    actorId: Types.ObjectId;
    actorName: string;
    decision: 'approved' | 'sent_back';
    note?: string;
  };
  'task.review_requested': {
    taskId: Types.ObjectId;
    code: string;
    title: string;
    reviewerId: Types.ObjectId | null;
    departmentId: Types.ObjectId;
    actorId: Types.ObjectId;
    actorName: string;
  };
  'task.assigned': {
    taskId: Types.ObjectId;
    code: string;
    title: string;
    ownerId: Types.ObjectId;
    actorId: Types.ObjectId;
    actorName: string;
  };
  'timer.auto_stopped': { userId: Types.ObjectId; reason: string };
  'leave.requested': {
    leaveId: Types.ObjectId;
    userId: Types.ObjectId;
    userName: string;
    startDay: string;
    endDay: string;
    workingDays: number;
  };
  'leave.decided': {
    leaveId: Types.ObjectId;
    userId: Types.ObjectId;
    actorId: Types.ObjectId;
    actorName: string;
    decision: 'approved' | 'declined';
    startDay: string;
    endDay: string;
    note?: string;
  };
  'comment.mentioned': {
    taskId: Types.ObjectId;
    code: string;
    title: string;
    mentionedIds: Types.ObjectId[];
    actorId: Types.ObjectId;
    actorName: string;
    excerpt: string;
  };
}

type Listener<K extends keyof DomainEvents> = (payload: DomainEvents[K]) => Promise<void> | void;
const listeners = new Map<keyof DomainEvents, Listener<never>[]>();

export function on<K extends keyof DomainEvents>(event: K, listener: Listener<K>): void {
  listeners.set(event, [...(listeners.get(event) ?? []), listener as Listener<never>]);
}

export async function emit<K extends keyof DomainEvents>(event: K, payload: DomainEvents[K]): Promise<void> {
  for (const listener of (listeners.get(event) ?? []) as Listener<K>[]) {
    try {
      await listener(payload);
    } catch (error) {
      logger.error({ err: error, event }, 'event listener failed');
    }
  }
}
