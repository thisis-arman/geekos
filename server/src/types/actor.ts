import { type Role } from '@geekos/shared';
import { type Types } from 'mongoose';

/** The signed-in person making a request, as policies and services see them. */
export interface Actor {
  id: string;
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: Role;
  departmentId: string | null;
  timeZone: string;
  sessionId: Types.ObjectId;
}
