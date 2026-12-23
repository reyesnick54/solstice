import { civicRecordDigest } from '../codec/hash.ts';

/** Governed verification epoch parameters (simulation defaults; ADR-0053 §8). */
export const SKYREY_VERIFICATION_PARAMS_TESTNET_V1 = 'skyrey.verification.params.testnet.v1' as const;

export type VerifierTier = 'BASIC' | 'ESTABLISHED';

export type SkyreyVerificationParamsV1 = Readonly<{
  readonly schemaVersion: 'cip.verification_params.v1';
  readonly parameterSetVersion: typeof SKYREY_VERIFICATION_PARAMS_TESTNET_V1;
  readonly epochDays: number;
  readonly commitWindowHours: number;
  readonly revealWindowHours: number;
  readonly settlementWindowHours: number;
  readonly challengeWindowDays: number;
  readonly beaconLookbackBlocks: number;
  readonly assignmentPerClaim: number;
  readonly goldTaskRateQ32: bigint;
  readonly quorum: number;
  readonly thetaQ32: bigint;
  readonly trustedCoreThresholdQ32: bigint;
  readonly paramsDigest: string;
}>;

export function buildSkyreyVerificationParamsV1(): SkyreyVerificationParamsV1 {
  const ONE = 1n << 32n;
  const base = Object.freeze({
    schemaVersion: 'cip.verification_params.v1' as const,
    parameterSetVersion: SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
    epochDays: 7,
    commitWindowHours: 48,
    revealWindowHours: 48,
    settlementWindowHours: 24,
    challengeWindowDays: 14,
    beaconLookbackBlocks: 64,
    assignmentPerClaim: 21,
    goldTaskRateQ32: (15n * ONE) / 100n,
    quorum: 15,
    thetaQ32: (67n * ONE) / 100n,
    trustedCoreThresholdQ32: (60n * ONE) / 100n,
  });
  const paramsDigest = civicRecordDigest('sunrey/civic/verification_params/v1', {
    ...base,
    goldTaskRateQ32: base.goldTaskRateQ32.toString(),
    thetaQ32: base.thetaQ32.toString(),
    trustedCoreThresholdQ32: base.trustedCoreThresholdQ32.toString(),
  });
  return Object.freeze({ ...base, paramsDigest });
}