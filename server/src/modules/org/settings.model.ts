/** `settings`: one company document, `_id: "company"` (ORG-01, ORG-06). */
import {
  CURRENCIES,
  DEFAULT_IDLE_PROMPT_MINUTES,
  DEFAULT_MONTHLY_COST_HOURS,
  DEFAULT_TIME_ENTRY_LOCK_HOURS,
  DEFAULT_TIMER_CAP_MINUTES,
  type Currency,
} from '@geekos/shared';
import { model, Schema } from 'mongoose';

export const COMPANY_SETTINGS_ID = 'company';

export interface SettingsDoc {
  _id: string;
  name: string;
  logoUrl: string | null;
  defaultTimeZone: string;
  weekendDays: number[];
  hoursPerDay: number;
  monthlyCostHours: number;
  leadCurrency: Currency;
  payrollCurrency: Currency;
  timerCapMinutes: number;
  idlePromptMinutes: number;
  timeEntryLockHours: number;
  /** Local time (HH:MM) for check-in reminders (CHK-04). */
  checkinReminderTime: string;
  digestTime: string;
  leaveCarryOverDays: number;
  companyTarget: { current: string; target: string; note: string } | null;
  updatedAt: Date;
}

const settingsSchema = new Schema<SettingsDoc>(
  {
    _id: { type: String, default: COMPANY_SETTINGS_ID },
    name: { type: String, default: 'AdGeek' },
    logoUrl: { type: String, default: null },
    defaultTimeZone: { type: String, default: 'Asia/Dhaka' },
    weekendDays: { type: [Number], default: [5] },
    hoursPerDay: { type: Number, default: 8, min: 1, max: 24 },
    monthlyCostHours: { type: Number, default: DEFAULT_MONTHLY_COST_HOURS, min: 1 },
    leadCurrency: { type: String, enum: CURRENCIES, default: 'AED' },
    payrollCurrency: { type: String, enum: CURRENCIES, default: 'BDT' },
    timerCapMinutes: { type: Number, default: DEFAULT_TIMER_CAP_MINUTES, min: 30 },
    idlePromptMinutes: { type: Number, default: DEFAULT_IDLE_PROMPT_MINUTES, min: 10 },
    timeEntryLockHours: { type: Number, default: DEFAULT_TIME_ENTRY_LOCK_HOURS, min: 1 },
    checkinReminderTime: { type: String, default: '10:30' },
    digestTime: { type: String, default: '08:00' },
    leaveCarryOverDays: { type: Number, default: 5 },
    companyTarget: {
      type: new Schema({ current: String, target: String, note: String }, { _id: false }),
      default: null,
    },
  },
  { timestamps: { createdAt: false, updatedAt: true }, versionKey: false },
);

export const Settings = model<SettingsDoc>('Settings', settingsSchema, 'settings');
