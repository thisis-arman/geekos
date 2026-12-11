export const LEAVE_KINDS = ['annual', 'sick', 'other'] as const;
export type LeaveKind = (typeof LEAVE_KINDS)[number];
export const LEAVE_KIND_LABELS: Record<LeaveKind, string> = {
  annual: 'Annual',
  sick: 'Sick',
  other: 'Other',
};

export const LEAVE_STATUSES = ['pending', 'approved', 'declined', 'cancelled'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

/** A holiday applies to everyone, or only to people in a named holiday group. */
export const HOLIDAY_SCOPE_ALL = 'all';
