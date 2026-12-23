import { ONE, q } from './fixed.ts';

export const SKYREY_POBV_PARAMETER_SET_TESTNET_V1 = 'skyrey.pobv.params.testnet.v1' as const;

export type PobvCoTimingParams = {
  readonly enabled: boolean;
  readonly commitWindowMs: number;
  readonly minCoTimingClaims: number;
};

export type PobvParameterSet = {
  readonly version: string;
  readonly betaPlus: bigint;
  readonly theta: bigint;
  readonly delta: bigint;
  readonly quorum: number;
  readonly iota: bigint;
  readonly gamma: bigint;
  readonly trustedCoreThreshold: bigint;
  readonly challengeWindowDays: number;
  readonly epochDays: number;
  readonly coreMinEpochs: number;
  readonly coreEntryGoldAccuracy: bigint;
  readonly coTiming: PobvCoTimingParams;
  readonly baseBallotWorkMinor: bigint;
  readonly goldBallotWorkMinor: bigint;
};

/** ADR-0053 §8 defaults (Q32.32). */
export const POBV_DEFAULT_PARAMS_TESTNET_V1: PobvParameterSet = Object.freeze({
  version: SKYREY_POBV_PARAMETER_SET_TESTNET_V1,
  betaPlus: q(2n, 5n),
  theta: q(67n, 100n),
  delta: q(1n, 4n),
  quorum: 15,
  iota: q(1n, 10n),
  gamma: q(3n, 20n),
  trustedCoreThreshold: q(3n, 5n),
  challengeWindowDays: 14,
  epochDays: 7,
  coreMinEpochs: 3,
  coreEntryGoldAccuracy: q(7n, 10n),
  coTiming: Object.freeze({
    enabled: false,
    commitWindowMs: 120_000,
    minCoTimingClaims: 4,
  }),
  baseBallotWorkMinor: 10_000n,
  goldBallotWorkMinor: 25_000n,
});

export type PobvAdversarialFloors = {
  readonly maxFalseCorroborationBrigade10Ppm: number;
  readonly maxFalseCorroborationBrigade20Ppm: number;
  readonly maxHonestFalseFlagPpm: number;
  readonly maxAttackerEmissionOverHonestWorkPpmAtBrigade30: number;
};

export const POBV_DEFAULT_ADVERSARIAL_FLOORS: PobvAdversarialFloors = Object.freeze({
  maxFalseCorroborationBrigade10Ppm: 0,
  maxFalseCorroborationBrigade20Ppm: 0,
  maxHonestFalseFlagPpm: 20,
  maxAttackerEmissionOverHonestWorkPpmAtBrigade30: 0,
});

export function weakenedPobvFloorsForTest(): PobvAdversarialFloors {
  return Object.freeze({
    ...POBV_DEFAULT_ADVERSARIAL_FLOORS,
    maxHonestFalseFlagPpm: 0,
  });
}

export function digestPobvParameterSet(params: PobvParameterSet): string {
  return [
    params.version,
    params.betaPlus.toString(),
    params.theta.toString(),
    params.delta.toString(),
    String(params.quorum),
    params.iota.toString(),
    params.gamma.toString(),
    params.trustedCoreThreshold.toString(),
    String(params.challengeWindowDays),
    String(params.epochDays),
    String(params.coreMinEpochs),
    params.coreEntryGoldAccuracy.toString(),
    params.coTiming.enabled ? '1' : '0',
    String(params.coTiming.commitWindowMs),
    String(params.coTiming.minCoTimingClaims),
    params.baseBallotWorkMinor.toString(),
    params.goldBallotWorkMinor.toString(),
  ].join('|');
}

export const BRIDGING_MODEL_ID = 'skyrey.pobv.bridge.two_camp_weighted.v1' as const;