import { type TimeEntrySource, type TimerStopReason } from '../constants/time';
import { type LocalDay } from '../domain/localDay';

export interface TimerView {
  id: string;
  taskId: string;
  subtaskId: string | null;
  task: { code: string; title: string; departmentId: string };
  subtaskTitle: string | null;
  /** Server clock (TIME-02): the client counts up from this. */
  startedAt: string;
  lastActivityAt: string;
  /** When the server will stop it if nobody does (TIME-04). */
  autoStopAt: string;
  /** Ask "still working?" after this many idle minutes. */
  idlePromptMinutes: number;
}

export interface TimeEntryView {
  id: string;
  userId: string;
  taskId: string;
  task: { code: string; title: string } | null;
  subtaskId: string | null;
  departmentId: string;
  minutes: number;
  source: TimeEntrySource;
  stopReason: TimerStopReason | null;
  startedAt: string | null;
  endedAt: string | null;
  localDay: LocalDay;
  note: string | null;
  /** TIME-06: locked entries can only be changed by Owner or Admin, with a reason. */
  locked: boolean;
  canEdit: boolean;
  /** PLUS-04: stopped by the system; shown on the morning "fix it?" card until checked. */
  needsCheck: boolean;
}

/** Result of stopping a timer: the entry, or null when the run was under a minute (TIME-03). */
export interface StopTimerResult {
  entry: TimeEntryView | null;
}
