import { type SopStep } from '@geekos/shared';

/** Drops empty steps and trims titles before saving. */
export const cleanSteps = (steps: SopStep[]) =>
  steps.filter((step) => step.title.trim()).map((step) => ({ ...step, title: step.title.trim() }));
