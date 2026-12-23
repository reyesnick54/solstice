import type { UtcInstant } from '@solstice/domain';

import { CIP_Q32_ONE } from '../claim-engine/isotonic.ts';
import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';

/** Frozen testnet PoBV / verification timing and gate defaults (ADR-0053 §8 + epoch windows). */
export const SKYREY_VERIFICATION_PARAMS_TESTNET_V1_ID = 'skyrey.verification.params.testnet.v1' as const;
export const SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID = 'skyrey.verification.params.testnet.v2' as const;

export type SkyreyVerificationParameterSetId =
  | typeof SKYREY_VERIFICATION_PARAMS_TESTNET_V1_ID
  | typeof SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID;

function q32Floor(num: bigint, den: bigint): bigint {
  return (num * CIP_Q32_ONE) / den;
}

export type SkyreyVerificationParameterSetV1 = Readonly<{
  readonly parameterSetVersion: SkyreyVerificationParameterSetId;
  readonly frozen: true;
  /** ADR-0053 §8 — emission epoch length in whole UTC days. */
  readonly epochDays: number;
  readonly registrationWindowDays: number;
  readonly commitWindowDays: number;
  readonly revealWindowDays: number;
  readonly settlementWindowDays: number;
  readonly betaPlusQ32: bigint;
  /**
   * When true, C4 compares `mu + b_c` against `betaPlusQ32` (P7.1). When false, only `b_c` is used (v1 replay).
   */
  readonly c4InterceptUsesMuPlusClaimIntercept: boolean;
  readonly thetaQ32: bigint;
  readonly deltaQ32: bigint;
  readonly quorum: number;
  readonly iotaQ32: bigint;
  readonly gammaQ32: bigint;
  readonly challengeWindowDays: number;
  readonly trustedCoreThresholdQ32: bigint;
  /** Wilson z-score squared (1.96²) in Q32.32 for trusted-core bound. */
  readonly wilsonZ2Q32: bigint;
  /** Default verifiers assigned per claim (blind assignment). */
  readonly assignKPerClaim: number;
  /** Finalized block lookback for epoch beacon (blocks). */
  readonly beaconLookbackBlocks: number;
  /** Correlated-surprise pair link: minimum co-surprised shared claims (with `collusionTauSurpriseQ32`). */
  readonly collusionMinCoSurprise: number;
  readonly collusionTauSurpriseQ32: bigint;
  /** Minimum shared rated claims before pair-wise collusion tests apply. */
  readonly collusionMinShared: number;
  /** Excess raw agreement rate (Q32) before a pair is linked by agreement alone. */
  readonly collusionTauQ32: bigint;
}>;

/** ADR-0053 §8 defaults; windows partition the 7-day epoch (1 + 3 + 2 + 1 days). */
export const SKYREY_VERIFICATION_PARAMS_TESTNET_V1: SkyreyVerificationParameterSetV1 = Object.freeze({
  parameterSetVersion: SKYREY_VERIFICATION_PARAMS_TESTNET_V1_ID,
  frozen: true,
  epochDays: 7,
  registrationWindowDays: 1,
  commitWindowDays: 3,
  revealWindowDays: 2,
  settlementWindowDays: 1,
  betaPlusQ32: q32Floor(40n, 100n),
  c4InterceptUsesMuPlusClaimIntercept: false,
  thetaQ32: q32Floor(67n, 100n),
  deltaQ32: q32Floor(25n, 100n),
  quorum: 15,
  iotaQ32: q32Floor(10n, 100n),
  gammaQ32: q32Floor(15n, 100n),
  challengeWindowDays: 14,
  trustedCoreThresholdQ32: q32Floor(60n, 100n),
  wilsonZ2Q32: q32Floor(38416n, 10000n),
  assignKPerClaim: 21,
  beaconLookbackBlocks: 64,
  collusionMinCoSurprise: 2,
  collusionTauSurpriseQ32: q32Floor(15n, 100n),
  collusionMinShared: 5,
  collusionTauQ32: q32Floor(10n, 100n),
});

/** Calibrated testnet set (P7.1): C4 uses `mu + b_c`; stricter co-surprise linking passes adversarial floors. */
export const SKYREY_VERIFICATION_PARAMS_TESTNET_V2: SkyreyVerificationParameterSetV1 = Object.freeze({
  ...SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  parameterSetVersion: SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID,
  c4InterceptUsesMuPlusClaimIntercept: true,
  collusionMinCoSurprise: 6,
  collusionTauSurpriseQ32: q32Floor(58n, 100n),
  collusionMinShared: 12,
  collusionTauQ32: q32Floor(38n, 100n),
});

/** Reduced quorum and no challenge delay for deterministic gate unit tests. */
export const SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE: SkyreyVerificationParameterSetV1 = Object.freeze({
  ...SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  quorum: 3,
  challengeWindowDays: 0,
});

const MS_PER_DAY = 86_400_000n;

export type VerificationEpochWindowSchedule = Readonly<{
  readonly epochId: string;
  readonly epochStartUtc: UtcInstant;
  readonly registrationOpenUtc: UtcInstant;
  readonly registrationCloseUtc: UtcInstant;
  readonly commitOpenUtc: UtcInstant;
  readonly commitCloseUtc: UtcInstant;
  readonly revealOpenUtc: UtcInstant;
  readonly revealCloseUtc: UtcInstant;
  readonly settlementOpenUtc: UtcInstant;
  readonly settlementCloseUtc: UtcInstant;
}>;

function addDaysUtc(start: UtcInstant, wholeDays: number): UtcInstant {
  const ms = Date.parse(start) + wholeDays * Number(MS_PER_DAY);
  return canonicalizeCegUtcInstant(new Date(ms).toISOString());
}

/** Canonical UTC instants for registration, commit, reveal, and settlement inside one epoch. */
export function verificationEpochWindowSchedule(
  epochId: string,
  epochStartUtc: UtcInstant,
  params: SkyreyVerificationParameterSetV1 = SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
): VerificationEpochWindowSchedule {
  const start = requireCanonicalCegUtcInstant(epochStartUtc);
  let cursor = start;
  const registrationOpenUtc = cursor;
  cursor = addDaysUtc(cursor, params.registrationWindowDays);
  const registrationCloseUtc = cursor;
  const commitOpenUtc = cursor;
  cursor = addDaysUtc(cursor, params.commitWindowDays);
  const commitCloseUtc = cursor;
  const revealOpenUtc = cursor;
  cursor = addDaysUtc(cursor, params.revealWindowDays);
  const revealCloseUtc = cursor;
  const settlementOpenUtc = cursor;
  cursor = addDaysUtc(cursor, params.settlementWindowDays);
  const settlementCloseUtc = cursor;
  const total =
    params.registrationWindowDays +
    params.commitWindowDays +
    params.revealWindowDays +
    params.settlementWindowDays;
  if (total !== params.epochDays) {
    throw new RangeError('verification windows must sum to epochDays');
  }
  return Object.freeze({
    epochId,
    epochStartUtc: start,
    registrationOpenUtc,
    registrationCloseUtc,
    commitOpenUtc,
    commitCloseUtc,
    revealOpenUtc,
    revealCloseUtc,
    settlementOpenUtc,
    settlementCloseUtc,
  });
}