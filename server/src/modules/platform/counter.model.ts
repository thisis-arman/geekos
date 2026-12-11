/**
 * `counters`: sequences that only ever grow, e.g. `{ _id: "task:VG", seq: 12 }` for task codes
 * (TASK-02). The next value comes from one atomic $inc, so two requests never share a number.
 */
import { type ClientSession, model, Schema } from 'mongoose';

interface CounterDoc {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<CounterDoc>(
  { _id: { type: String, required: true }, seq: { type: Number, required: true } },
  { versionKey: false },
);

export const Counter = model<CounterDoc>('Counter', counterSchema);

export async function nextSequence(name: string, session?: ClientSession): Promise<number> {
  const counter = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, new: true, session: session ?? null },
  ).lean();
  if (!counter) throw new Error(`Counter ${name} could not be incremented`);
  return counter.seq;
}
