import type { UtcInstant } from '../../../../domain/src/time.ts';

export type TreasuryStressSchedule = {
  readonly cronSandboxUtc: string;
  readonly eventTriggers: readonly string[];
};

export const DEFAULT_TREASURY_STRESS_SCHEDULE: TreasuryStressSchedule = Object.freeze({
  cronSandboxUtc: '0 6 * * *',
  eventTriggers: Object.freeze([
    'TreasuryExposureElevated',
    'verified_exposure_material_change',
    'liquidity_reservation_breach',
    'atlas_reconciliation_exception',
  ]),
});

export function shouldReassessOnExposureChange(input: {
  readonly priorExposureMinor: bigint;
  readonly currentExposureMinor: bigint;
  readonly materialityThresholdMinor: bigint;
  readonly now: UtcInstant;
  readonly lastRunAt: UtcInstant | null;
  readonly minIntervalMs: number;
}): boolean {
  const delta =
    input.currentExposureMinor >= input.priorExposureMinor
      ? input.currentExposureMinor - input.priorExposureMinor
      : input.priorExposureMinor - input.currentExposureMinor;
  if (delta < input.materialityThresholdMinor) {
    return false;
  }
  if (input.lastRunAt && Date.parse(input.now) - Date.parse(input.lastRunAt) < input.minIntervalMs) {
    return false;
  }
  return true;
}