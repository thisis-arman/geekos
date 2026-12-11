export const SOP_STATUSES = ['draft', 'live'] as const;
export type SopStatus = (typeof SOP_STATUSES)[number];

export const NOTE_KINDS = ['note', 'meeting', 'idea', 'link'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const RECURRENCE_KINDS = ['none', 'workdays', 'weekly', 'monthly'] as const;
export type RecurrenceKind = (typeof RECURRENCE_KINDS)[number];
export const RECURRENCE_LABELS: Record<RecurrenceKind, string> = {
  none: 'Does not repeat',
  workdays: 'Every work day',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

/** Monthly templates run on day 1–28 so every month has that day. */
export const MAX_MONTHLY_RUN_DAY = 28;
