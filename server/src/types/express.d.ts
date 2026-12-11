import { type Types } from 'mongoose';
import { type Actor } from './actor';

declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate` when a full session is present. */
      actor?: Actor;
      /** Set when the person entered a correct password but still owes the two-step code. */
      pendingMfaSessionId?: Types.ObjectId;
      /** Set by `authenticate`: the signed-in person still has to change their password or turn on two-step sign-in. */
      setupRequired?: 'password' | 'mfa' | null;
    }
  }
}

export {};
