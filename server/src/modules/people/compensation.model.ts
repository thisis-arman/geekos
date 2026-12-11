/**
 * `compensations`: private pay data, kept apart from `users` so no ordinary query can leak it
 * (ADR 0004). Readable by the Owner and the person only; writable by the Owner only.
 */
import { CURRENCIES, type Currency } from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

export interface StoredMoney {
  amountMinor: number;
  currency: Currency;
}

export interface CompensationDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  salary: StoredMoney | null;
  salaryCap: StoredMoney | null;
  capByDay: string | null;
  growthNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export const moneySchemaDefinition = new Schema<StoredMoney>(
  {
    amountMinor: { type: Number, required: true, min: 0, validate: Number.isInteger },
    currency: { type: String, enum: CURRENCIES, required: true },
  },
  { _id: false },
);

const compensationSchema = new Schema<CompensationDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    salary: { type: moneySchemaDefinition, default: null },
    salaryCap: { type: moneySchemaDefinition, default: null },
    capByDay: { type: String, default: null },
    growthNote: { type: String, default: null },
  },
  { timestamps: true },
);
compensationSchema.index({ userId: 1 }, { unique: true });

export const Compensation = model<CompensationDoc>('Compensation', compensationSchema);
