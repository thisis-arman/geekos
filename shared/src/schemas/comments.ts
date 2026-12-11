import { z } from 'zod';
import { objectIdSchema } from './common';

/** TASK-09: the client sends the ids of the people it @mentioned. */
export const commentSchema = z.strictObject({
  body: z.string().trim().min(1, 'Write something').max(5000),
  mentionIds: z.array(objectIdSchema).max(20).default([]),
});
export type CommentInput = z.input<typeof commentSchema>;
