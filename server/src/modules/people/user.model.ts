/** `users`: everyone who can sign in. See docs/02-data-model.md#users. */
import {
  DEFAULT_WEEKLY_MINUTES,
  ROLES,
  USER_STATUSES,
  type NotificationPrefs,
  type Role,
  type UserStatus,
} from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

export interface UserDoc {
  _id: Types.ObjectId;
  name: string;
  initials: string;
  email: string;
  passwordHash: string;
  mustChangePassword: boolean;
  role: Role;
  title: string | null;
  departmentId: Types.ObjectId | null;
  timeZone: string;
  weeklyMinutes: number;
  workDays: number[];
  annualLeaveDays: number;
  holidayGroups: string[];
  mission: string | null;
  responsibilities: string[];
  status: UserStatus;
  failedLoginCount: number;
  lockedUntil: Date | null;
  mfa: {
    enabled: boolean;
    secretEncrypted: string | null;
    pendingSecretEncrypted: string | null;
    recoveryCodeHashes: string[];
  };
  notificationPrefs: NotificationPrefs;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** "Kazi Tasif" → "KT"; "Irfan" → "IR". */
export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/);
  const letters = parts.length > 1 ? `${parts[0]?.[0] ?? ''}${parts.at(-1)?.[0] ?? ''}` : name.slice(0, 2);
  return letters.toUpperCase();
}

const userSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true },
    initials: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, default: false },
    role: { type: String, enum: ROLES, required: true },
    title: { type: String, default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    timeZone: { type: String, required: true },
    weeklyMinutes: { type: Number, default: DEFAULT_WEEKLY_MINUTES, min: 0 },
    workDays: { type: [Number], default: [0, 1, 2, 3, 4, 6] },
    annualLeaveDays: { type: Number, default: 14, min: 0 },
    holidayGroups: { type: [String], default: [] },
    mission: { type: String, default: null },
    responsibilities: { type: [String], default: [] },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    failedLoginCount: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    mfa: {
      enabled: { type: Boolean, default: false },
      secretEncrypted: { type: String, default: null, select: false },
      pendingSecretEncrypted: { type: String, default: null, select: false },
      recoveryCodeHashes: { type: [String], default: [], select: false },
    },
    notificationPrefs: { type: Schema.Types.Mixed, default: () => ({}) },
    lastSeenAt: { type: Date, default: null },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ departmentId: 1, status: 1 });

userSchema.pre('validate', function setInitials() {
  if (this.isModified('name') || !this.initials) this.initials = initialsFor(this.name);
});

export const User = model<UserDoc>('User', userSchema);
