import type { ExposureLimitRule, FundingFinalityEvidence, UnresolvedExposureSnapshot } from './types.ts';

export const DEFAULT_EXPOSURE_LIMITS: readonly ExposureLimitRule[] = Object.freeze([
  Object.freeze({
    limitId: 'aggregate-unresolved',
    maxUnresolvedExposureMinor: 25_000_000_00n,
  }),
  Object.freeze({
    limitId: 'card-chargeback-rail',
    railId: 'prism-sim-card-funding',
    maxUnresolvedExposureMinor: 500_000_00n,
  }),
  Object.freeze({
    limitId: 'stablecoin-fiat-pending',
    railId: 'prism-sim-stablecoin-fiat-bridge',
    maxUnresolvedExposureMinor: 2_000_000_00n,
  }),
]);

export type LimitBreach = {
  readonly limitId: string;
  readonly observedMinor: string;
  readonly maxMinor: string;
  readonly dimension: string;
};

export function evaluateExposureLimits(input: {
  readonly snapshot: UnresolvedExposureSnapshot;
  readonly funding: readonly FundingFinalityEvidence[];
  readonly limits?: readonly ExposureLimitRule[];
}): readonly LimitBreach[] {
  const rules = input.limits ?? DEFAULT_EXPOSURE_LIMITS;
  const breaches: LimitBreach[] = [];

  for (const rule of rules) {
    let observed = 0n;
    let dimension = 'aggregate';
    if (rule.limitId === 'aggregate-unresolved') {
      observed = input.snapshot.totalUnresolvedMinor;
      dimension = 'aggregate';
    } else if (rule.railId) {
      observed = BigInt(input.snapshot.byProvider[rule.railId] ?? '0');
      dimension = `rail:${rule.railId}`;
    } else if (rule.providerId) {
      observed = input.funding
        .filter((row) => row.railProfileId.startsWith(rule.providerId ?? ''))
        .reduce((acc, row) => acc + row.confirmedAmountMinor, 0n);
      dimension = `provider:${rule.providerId}`;
    } else if (rule.currency) {
      observed = BigInt(input.snapshot.byCurrency[rule.currency] ?? '0');
      dimension = `currency:${rule.currency}`;
    }
    if (observed > rule.maxUnresolvedExposureMinor) {
      breaches.push(
        Object.freeze({
          limitId: rule.limitId,
          observedMinor: observed.toString(),
          maxMinor: rule.maxUnresolvedExposureMinor.toString(),
          dimension,
        }),
      );
    }
  }
  return Object.freeze(breaches);
}