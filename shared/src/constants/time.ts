/** How a time entry was created. */
export const TIME_ENTRY_SOURCES = ['timer', 'manual', 'quick_add'] as const;
export type TimeEntrySource = (typeof TIME_ENTRY_SOURCES)[number];

/** Why a running timer stopped. */
export const TIMER_STOP_REASONS = ['manual', 'switched', 'cap', 'end_of_day', 'idle'] as const;
export type TimerStopReason = (typeof TIMER_STOP_REASONS)[number];

/** Company defaults; each can be changed in Settings. */
export const DEFAULT_TIMER_CAP_MINUTES = 600;
export const DEFAULT_IDLE_PROMPT_MINUTES = 120;
export const DEFAULT_TIME_ENTRY_LOCK_HOURS = 24;
export const DEFAULT_WEEKLY_MINUTES = 40 * 60;
export const DEFAULT_MONTHLY_COST_HOURS = 160;

/** Timer runs shorter than this are discarded (TIME-03). */
export const MIN_LOGGED_MINUTES = 1;
