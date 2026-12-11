export const SITE_HEALTH = ['on_track', 'at_risk', 'behind'] as const;
export type SiteHealth = (typeof SITE_HEALTH)[number];

export const LEAD_STAGE_OUTCOMES = ['open', 'won', 'lost'] as const;
export type LeadStageOutcome = (typeof LEAD_STAGE_OUTCOMES)[number];

export const LEAD_SOURCES = ['manual', 'webhook'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const SCORECARD_STATUSES = ['on_track', 'at_risk', 'off_track'] as const;
export type ScorecardStatus = (typeof SCORECARD_STATUSES)[number];
