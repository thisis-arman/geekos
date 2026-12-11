/** `leadPipelines` and `leads` (LEAD-01–02). */
import {
  CURRENCIES,
  LEAD_SOURCES,
  LEAD_STAGE_OUTCOMES,
  type Currency,
  type LeadSource,
  type LeadStageOutcome,
} from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

export const DEFAULT_STAGES: { key: string; label: string; outcome: LeadStageOutcome }[] = [
  { key: 'new', label: 'New', outcome: 'open' },
  { key: 'contacted', label: 'Contacted', outcome: 'open' },
  { key: 'quoted', label: 'Quoted', outcome: 'open' },
  { key: 'won', label: 'Won', outcome: 'won' },
  { key: 'lost', label: 'Lost', outcome: 'lost' },
];

export interface PipelineDoc {
  _id: Types.ObjectId;
  departmentId: Types.ObjectId;
  stages: { key: string; label: string; outcome: LeadStageOutcome; order: number }[];
}
const pipelineSchema = new Schema<PipelineDoc>(
  {
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, unique: true },
    stages: [
      {
        _id: false,
        key: String,
        label: String,
        outcome: { type: String, enum: LEAD_STAGE_OUTCOMES },
        order: Number,
      },
    ],
  },
  { timestamps: true },
);
export const LeadPipeline = model<PipelineDoc>('LeadPipeline', pipelineSchema);

export interface LeadDoc {
  _id: Types.ObjectId;
  departmentId: Types.ObjectId;
  siteId: Types.ObjectId | null;
  receivedDay: string;
  customer: { name: string; phone: string | null; email: string | null };
  area: string | null;
  job: string | null;
  /** Whole currency units (leads are estimates, not accounting). */
  value: { amount: number; currency: Currency } | null;
  partner: string | null;
  stageKey: string;
  ownerId: Types.ObjectId | null;
  followUpDay: string | null;
  lastTouchedAt: Date;
  source: LeadSource;
  note: string | null;
  deletedAt: Date | null;
  createdAt: Date;
}
const leadSchema = new Schema<LeadDoc>(
  {
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', default: null },
    receivedDay: { type: String, required: true },
    customer: {
      name: { type: String, required: true },
      phone: { type: String, default: null },
      email: { type: String, default: null },
    },
    area: { type: String, default: null },
    job: { type: String, default: null },
    value: {
      type: new Schema({ amount: Number, currency: { type: String, enum: CURRENCIES } }, { _id: false }),
      default: null,
    },
    partner: { type: String, default: null },
    stageKey: { type: String, required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    followUpDay: { type: String, default: null },
    lastTouchedAt: { type: Date, default: () => new Date() },
    source: { type: String, enum: LEAD_SOURCES, default: 'manual' },
    note: { type: String, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
leadSchema.index({ departmentId: 1, receivedDay: -1 });
leadSchema.index({ departmentId: 1, stageKey: 1 });
leadSchema.index({ followUpDay: 1 });
export const Lead = model<LeadDoc>('Lead', leadSchema);
