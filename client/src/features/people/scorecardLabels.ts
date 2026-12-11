import { type ScorecardStatus } from '@geekos/shared';

export const STATUS_LABELS: Record<ScorecardStatus, string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  off_track: 'Off track',
};
export const STATUS_TONES = { on_track: 'good', at_risk: 'warn', off_track: 'bad' } as const;
