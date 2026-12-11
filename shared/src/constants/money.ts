/** Leads are valued in AED; pay is in BDT (ORG-01). Amounts are stored in minor units. */
export const CURRENCIES = ['AED', 'BDT'] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Minor units per major unit: 1 AED = 100 fils, 1 BDT = 100 poisha. */
export const MINOR_UNITS: Record<Currency, number> = { AED: 100, BDT: 100 };
