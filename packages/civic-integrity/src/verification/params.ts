import type { UtcInstant } from '@solstice/domain';

import { CIP_Q32_ONE } from '../claim-engine/isotonic.ts';
import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { ONE, q } from './fixed.ts';

/** Frozen testnet PoBV / verification timing and gate defaults (ADR-0053 §8 + epoch windows). */
export const SKYREY_VERIFICATION_PARAMS_TESTNET_V1_ID = 'skyrey.verification.params.testnet.v1' as const;

function q32Floor(num: bigint, den: bigint): bigint {
  return (num * CIP_Q32_ONE) / den;
}

export type SkyreyVerificationParameterSetV1 = Readonly<{
  readonly parameterSetVersion: typeof SKYREY_VERIFICATION_PARAMS_TESTNET_V1_ID;
  readonly frozen: true;
  /** ADR-0053 §8 — emission epoch length in whole UTC days. */
  readonly epochDays: number;
  readonly registrationWindowDays: number;
  readonly commitWindowDays: number;
  readonly revealWindowDays: number;
  readonly settlementWindowDays: number;
  readonly betaPlusQ32: bigint;
  readonly thetaQ32: bigint;
  readonly deltaQ32: bigint;
  readonly quorum: number;
  readonly iotaQ32: bigint;
  readonly gammaQ32: bigint;
  readonly challengeWindowDays: number;
  readonly trustedCoreThresholdQ32: bigint;
  /** Default verifiers assigned per claim (blind assignment). */
  readonly assignKPerClaim: number;
  /** Finalized block lookback for epoch beacon (blocks). */
  readonly beaconLookbackBlocks: number;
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
  thetaQ32: q32Floor(67n, 100n),
  deltaQ32: q32Floor(25n, 100n),
  quorum: 15,
  iotaQ32: q32Floor(10n, 100n),
  gammaQ32: q32Floor(15n, 100n),
  challengeWindowDays: 14,
  trustedCoreThresholdQ32: q32Floor(60n, 100n),
  assignKPerClaim: 21,
  beaconLookbackBlocks: 64,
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

/** Bridging / trusted-core governance defaults in Q32.32 (ADR-0053 §8). */
export const POV_THETA_Q32 = q(67n, 100n);
export const POV_DELTA_Q32 = q(25n, 100n);
export const POV_TRUSTED_CORE_THRESHOLD_Q32 = q(60n, 100n);
export const POV_INTERCEPT_SIGNAL_FLOOR_Q32 = q(40n, 100n);

export const DEFAULT_MIN_CORE_TOTAL = 30;
export const DEFAULT_MIN_CORE_RATINGS = 7;
export const DEFAULT_MIN_CORE_SIZE = 30;

/** Wilson z ≈ 1.96 (95% interval). */
export const WILSON_Z_Q32 = q(196n, 100n);

export type PobvBridgeFitParams = Readonly<{
  readonly lrQ32: bigint;
  readonly regInterceptQ32: bigint;
  readonly regFactorQ32: bigint;
  readonly epochs: number;
}>;

export const DEFAULT_BRIDGE_FIT_PARAMS: PobvBridgeFitParams = Object.freeze({
  lrQ32: q(15n, 10_000n),
  regInterceptQ32: q(5n, 1000n),
  regFactorQ32: q(5n, 1000n),
  epochs: 96,
});

export const DEFAULT_FOLD_EPOCHS = 48;

export const DEFAULT_BOOTSTRAP_PARAMS = Object.freeze({
  minCoreTotal: DEFAULT_MIN_CORE_TOTAL,
  minCoreSize: DEFAULT_MIN_CORE_SIZE,
  minCoreRatings: DEFAULT_MIN_CORE_RATINGS,
  trustedCoreThresholdQ32: POV_TRUSTED_CORE_THRESHOLD_Q32,
});

export function assertBridgeFitParams(params: PobvBridgeFitParams): void {
  if (params.epochs <= 0) {
    throw new RangeError('epochs must be positive');
  }
  if (params.lrQ32 < 0n || params.lrQ32 > ONE) {
    throw new RangeError('lr out of Q32 range');
  }
}