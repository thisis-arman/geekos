/** `departments` (ORG-02). The code is used in task codes and never changes after the first task. */
import { model, Schema, type Types } from 'mongoose';

export interface DepartmentDoc {
  _id: Types.ObjectId;
  name: string;
  code: string;
  color: string;
  leadId: Types.ObjectId | null;
  order: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const departmentSchema = new Schema<DepartmentDoc>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    color: { type: String, required: true },
    leadId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    order: { type: Number, default: 0 },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
departmentSchema.index({ code: 1 }, { unique: true });

export const Department = model<DepartmentDoc>('Department', departmentSchema);
