import { type LocalDay } from '../domain/localDay';
import { type LeaveKind, type LeaveStatus } from '../constants/rhythm';

export interface LeaveView {
  id: string;
  userId: string;
  requestedById: string;
  startDay: LocalDay;
  endDay: LocalDay;
  kind: LeaveKind;
  workingDays: number;
  status: LeaveStatus;
  note: string | null;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  canCancel: boolean;
  canDecide: boolean;
}

/** LEAVE-03: annual leave for one calendar year. */
export interface LeaveBalance {
  year: number;
  allowance: number;
  carriedOver: number;
  used: number;
  pending: number;
  left: number;
}
