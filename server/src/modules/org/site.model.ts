/** `sites` (ORG-03): websites the team works on, own or for clients. */
import { SITE_HEALTH, type SiteHealth } from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

export interface SiteDoc {
  _id: Types.ObjectId;
  domain: string;
  departmentId: Types.ObjectId;
  ownerId: Types.ObjectId | null;
  isClient: boolean;
  clientName: string | null;
  health: SiteHealth;
  note: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const siteSchema = new Schema<SiteDoc>(
  {
    domain: { type: String, required: true, lowercase: true, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isClient: { type: Boolean, default: false },
    clientName: { type: String, default: null },
    health: { type: String, enum: SITE_HEALTH, default: 'on_track' },
    note: { type: String, default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
siteSchema.index({ domain: 1 }, { unique: true });
siteSchema.index({ departmentId: 1, active: 1 });

export const Site = model<SiteDoc>('Site', siteSchema);
