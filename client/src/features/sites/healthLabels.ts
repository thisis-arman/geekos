import { type SiteHealth } from '@geekos/shared';

export const HEALTH_LABELS: Record<SiteHealth, string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  behind: 'Behind',
};
