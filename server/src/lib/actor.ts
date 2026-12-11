import { type Request } from 'express';
import { Types } from 'mongoose';
import { type Actor } from '../types/actor';
import { errors } from './errors';

/** The signed-in person; use in controllers behind `requireAuth`. */
export function actorOf(req: Request): Actor {
  if (!req.actor) throw errors.unauthenticated();
  return req.actor;
}

/** Acts as a person outside a request (jobs, digests); no session behind it. */
export function actorForUser(user: {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: Actor['role'];
  departmentId: Types.ObjectId | null;
  timeZone: string;
}): Actor {
  return {
    id: user._id.toString(),
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId?.toString() ?? null,
    timeZone: user.timeZone,
    sessionId: new Types.ObjectId(),
  };
}
