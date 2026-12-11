/** `siteWeeks` (SITE-01) and `csLogs` (DAY-07). */
import { model, Schema, type Types } from 'mongoose';

export interface SiteWeekDoc {
  _id: Types.ObjectId;
  siteId: Types.ObjectId;
  weekStartDay: string;
  sessions: number | null;
  orders: number | null;
  leads: number | null;
  note: string | null;
  enteredById: Types.ObjectId;
}
const siteWeekSchema = new Schema<SiteWeekDoc>(
  {
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', required: true },
    weekStartDay: { type: String, required: true },
    sessions: { type: Number, default: null },
    orders: { type: Number, default: null },
    leads: { type: Number, default: null },
    note: { type: String, default: null },
    enteredById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
siteWeekSchema.index({ siteId: 1, weekStartDay: 1 }, { unique: true });
export const SiteWeek = model<SiteWeekDoc>('SiteWeek', siteWeekSchema, 'siteWeeks');

export interface CsLogDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  day: string;
  chats: number;
  firstReplyMinutes: number | null;
  ordersConfirmed: number;
  complaints: number;
}
const csLogSchema = new Schema<CsLogDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true },
    chats: { type: Number, default: 0 },
    firstReplyMinutes: { type: Number, default: null },
    ordersConfirmed: { type: Number, default: 0 },
    complaints: { type: Number, default: 0 },
  },
  { timestamps: true },
);
csLogSchema.index({ userId: 1, day: 1 }, { unique: true });
csLogSchema.index({ day: 1 });
export const CsLog = model<CsLogDoc>('CsLog', csLogSchema, 'csLogs');
