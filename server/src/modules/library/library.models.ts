/** Library collections: SOPs with versions, task templates and notes (SOP, TPL, NOTE). */
import {
  NOTE_KINDS,
  RECURRENCE_KINDS,
  SOP_STATUSES,
  TASK_PRIORITIES,
  type NoteKind,
  type Recurrence,
  type SopStep,
  type TaskPriority,
} from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

const stepSchema = new Schema<SopStep>(
  {
    title: { type: String, required: true },
    required: { type: Boolean, default: false },
    estimateMinutes: { type: Number, default: null },
  },
  { _id: false },
);

export interface SopDoc {
  _id: Types.ObjectId;
  title: string;
  category: string;
  version: number;
  ownerId: Types.ObjectId;
  departmentId: Types.ObjectId | null;
  status: 'draft' | 'live';
  summary: string;
  body: string;
  steps: SopStep[];
  usedCount: number;
  deletedAt: Date | null;
  updatedAt: Date;
}

const sopSchema = new Schema<SopDoc>(
  {
    title: { type: String, required: true },
    category: { type: String, default: 'General' },
    version: { type: Number, default: 1 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    status: { type: String, enum: SOP_STATUSES, default: 'draft' },
    summary: { type: String, default: '' },
    body: { type: String, default: '' },
    steps: { type: [stepSchema], default: [] },
    usedCount: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
sopSchema.index({ title: 'text', body: 'text' });
export const Sop = model<SopDoc>('Sop', sopSchema);

/** SOP-03: the content of a live SOP before each save. */
export interface SopVersionDoc {
  _id: Types.ObjectId;
  sopId: Types.ObjectId;
  version: number;
  title: string;
  body: string;
  steps: SopStep[];
  editedById: Types.ObjectId;
  createdAt: Date;
}
const sopVersionSchema = new Schema<SopVersionDoc>(
  {
    sopId: { type: Schema.Types.ObjectId, ref: 'Sop', required: true },
    version: { type: Number, required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    steps: { type: [stepSchema], default: [] },
    editedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
sopVersionSchema.index({ sopId: 1, version: 1 }, { unique: true });
export const SopVersion = model<SopVersionDoc>('SopVersion', sopVersionSchema);

export interface TemplateDoc {
  _id: Types.ObjectId;
  title: string;
  sopId: Types.ObjectId | null;
  steps: SopStep[];
  departmentId: Types.ObjectId;
  siteId: Types.ObjectId | null;
  ownerId: Types.ObjectId;
  reviewerId: Types.ObjectId | null;
  createdById: Types.ObjectId;
  priority: TaskPriority;
  estimateMinutes: number | null;
  recurrence: Recurrence;
  nextRunDay: string | null;
  active: boolean;
  deletedAt: Date | null;
}
const templateSchema = new Schema<TemplateDoc>(
  {
    title: { type: String, required: true },
    sopId: { type: Schema.Types.ObjectId, ref: 'Sop', default: null },
    steps: { type: [stepSchema], default: [] },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', default: null },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reviewerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'normal' },
    estimateMinutes: { type: Number, default: null },
    recurrence: {
      kind: { type: String, enum: RECURRENCE_KINDS, default: 'none' },
      weekday: { type: Number },
      monthDay: { type: Number },
    },
    nextRunDay: { type: String, default: null },
    active: { type: Boolean, default: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
templateSchema.index({ active: 1, nextRunDay: 1 });
export const TaskTemplate = model<TemplateDoc>('TaskTemplate', templateSchema);

export interface NoteDoc {
  _id: Types.ObjectId;
  authorId: Types.ObjectId;
  kind: NoteKind;
  title: string;
  body: string;
  url: string | null;
  pinned: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
const noteSchema = new Schema<NoteDoc>(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: NOTE_KINDS, default: 'note' },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    url: { type: String, default: null },
    pinned: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
noteSchema.index({ pinned: -1, updatedAt: -1 });
export const Note = model<NoteDoc>('Note', noteSchema);
