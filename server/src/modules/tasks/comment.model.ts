/** `comments` on tasks (TASK-09). Mentions are stored as user ids so names can change. */
import { model, Schema, type Types } from 'mongoose';

export interface CommentDoc {
  _id: Types.ObjectId;
  taskId: Types.ObjectId;
  authorId: Types.ObjectId;
  body: string;
  mentionIds: Types.ObjectId[];
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
}

const commentSchema = new Schema<CommentDoc>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true },
    mentionIds: { type: [Schema.Types.ObjectId], default: [] },
    editedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
commentSchema.index({ taskId: 1, createdAt: 1 });

export const Comment = model<CommentDoc>('Comment', commentSchema);
