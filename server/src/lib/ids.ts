import { Types } from 'mongoose';

/** Converts a validated 24-hex id string to an ObjectId. */
export function oid(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

/** Converts an optional id; null and undefined pass through. */
export function oidOrNull(id: string | null | undefined): Types.ObjectId | null {
  return id ? new Types.ObjectId(id) : null;
}

/** An ObjectId (or null) as a string for API responses. */
export function idString(id: Types.ObjectId | null | undefined): string | null {
  return id ? id.toString() : null;
}

/** True when two ids (ObjectId or string) point to the same document. */
export function sameId(
  a: Types.ObjectId | string | null | undefined,
  b: Types.ObjectId | string | null | undefined,
): boolean {
  return a != null && b != null && a.toString() === b.toString();
}
