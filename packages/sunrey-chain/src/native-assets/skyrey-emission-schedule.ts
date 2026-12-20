/**
 * SkyRey testnet emission parameter sets and declining epoch cap (testnet v3).
 * Must match `skyrey_emission_schedule.rs`.
 */

export const SKYREY_TESTNET_PARAMETER_SET_VERSION_V2 = 'skyrey.emission.params.testnet.v2' as const;
export const SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 = 'skyrey.emission.params.testnet.v3' as const;
export const SKYREY_TESTNET_ACTIVE_PARAMETER_SET_VERSION = SKYREY_TESTNET_PARAMETER_SET_VERSION_V3;

export const SKYREY_TESTNET_V3_CAP_INITIAL_MINOR = 10_000_000_000_000n;
export const SKYREY_TESTNET_V3_CAP_FLOOR_MINOR = 100_000_000_000n;
export const SKYREY_TESTNET_V3_DECAY_NUM = 99n;
export const SKYREY_TESTNET_V3_DECAY_DEN = 100n;
export const SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS = 52n;

export const SKYREY_TESTNET_V3_PHI_MINOR_PPM = 500_000n;
export const SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS = 1n;
export const SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS = 14n * 24n * 60n * 60n;
export const SKYREY_TESTNET_V3_QUAL_CHALLENGE_WINDOW_BLOCKS = 10n;
export const SKYREY_TESTNET_V3_BLOCKS_PER_EPOCH = 6n;
export const SKYREY_TESTNET_V3_MAX_EPOCHS = 520n;

export const SKYREY_TESTNET_V3_EMIT_EPOCH_TX_VERSION = 2;
export const SKYREY_TESTNET_V3_EMIT_EPOCH_PAYLOAD_TAG = 'NativeAssetEmitEpochV2' as const;
export const SKYREY_TESTNET_V3_SETTLEMENT_ANCHOR_TAG = 'SkyReySettlementAnchorV1' as const;
export const SKYREY_TESTNET_V3_WISE_SPLIT_RULE_ID =
  'skyrey.wise.split.largest_remainder_by_pseudonym.v1' as const;

export const SKYREY_TESTNET_V3_FROZEN_CONTENT_SHA256 =
  'd546928760f1e64aeee35972c66ac392838f69e38e0a54068cd7b5785d92aaf6' as const;

/** @see skyrey_emission_schedule.rs for integer order of operations. */
export function skyreyTestnetV3EpochCap(epoch: bigint): bigint {
  if (epoch <= 0n) {
    throw new RangeError('epoch must be positive');
  }
  const steps = (epoch - 1n) / SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS;
  let cap = SKYREY_TESTNET_V3_CAP_INITIAL_MINOR;
  for (let i = 0n; i < steps; i++) {
    cap = (cap * SKYREY_TESTNET_V3_DECAY_NUM) / SKYREY_TESTNET_V3_DECAY_DEN;
  }
  return cap < SKYREY_TESTNET_V3_CAP_FLOOR_MINOR ? SKYREY_TESTNET_V3_CAP_FLOOR_MINOR : cap;
}

export function isSkyreyTestnetEmissionParameterSet(version: string): boolean {
  return (
    version === SKYREY_TESTNET_PARAMETER_SET_VERSION_V2 ||
    version === SKYREY_TESTNET_PARAMETER_SET_VERSION_V3
  );
}

export function skyreyTestnetEpochCap(parameterSetVersion: string, epoch: bigint): bigint {
  if (parameterSetVersion === SKYREY_TESTNET_PARAMETER_SET_VERSION_V2) {
    if (epoch <= 0n) {
      throw new RangeError('epoch must be positive');
    }
    return SKYREY_TESTNET_V3_CAP_INITIAL_MINOR;
  }
  if (parameterSetVersion === SKYREY_TESTNET_PARAMETER_SET_VERSION_V3) {
    return skyreyTestnetV3EpochCap(epoch);
  }
  throw new TypeError('unauthorized parameter set');
}

export function skyreyTestnetCumulativeCapsThrough(
  parameterSetVersion: string,
  epoch: bigint,
): bigint {
  if (epoch <= 0n) {
    return 0n;
  }
  let sum = 0n;
  for (let e = 1n; e <= epoch; e++) {
    sum += skyreyTestnetEpochCap(parameterSetVersion, e);
  }
  return sum;
}

export const SKYREY_TESTNET_EMISSION_PARAMS_V3 = Object.freeze({
  parameterSetVersion: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
  capInitialMinor: SKYREY_TESTNET_V3_CAP_INITIAL_MINOR,
  capFloorMinor: SKYREY_TESTNET_V3_CAP_FLOOR_MINOR,
  decayNum: SKYREY_TESTNET_V3_DECAY_NUM,
  decayDen: SKYREY_TESTNET_V3_DECAY_DEN,
  decayPeriodEpochs: SKYREY_TESTNET_V3_DECAY_PERIOD_EPOCHS,
  phiMinorPpm: SKYREY_TESTNET_V3_PHI_MINOR_PPM,
  emissionDelayBlocks: SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS,
  challengeWindowBlocks: SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS,
  emitEpochTxVersion: SKYREY_TESTNET_V3_EMIT_EPOCH_TX_VERSION,
  emitEpochPayloadTag: SKYREY_TESTNET_V3_EMIT_EPOCH_PAYLOAD_TAG,
  settlementAnchorTag: SKYREY_TESTNET_V3_SETTLEMENT_ANCHOR_TAG,
  wiseSplitRuleId: SKYREY_TESTNET_V3_WISE_SPLIT_RULE_ID,
  frozen: true as const,
  legalReviewState: 'RESEARCH_REQUIRED' as const,
});

export function wiseParameterSetForEpoch(
  parameterSetVersion: string,
  epoch: bigint,
): {
  readonly capEMinor: bigint;
  readonly phiMinorPpm: bigint;
  readonly emissionDelayBlocks: bigint;
  readonly challengeWindowBlocks: bigint;
  readonly blocksPerEpoch: bigint;
} {
  const capEMinor = skyreyTestnetEpochCap(parameterSetVersion, epoch);
  if (parameterSetVersion === SKYREY_TESTNET_PARAMETER_SET_VERSION_V2) {
    return Object.freeze({
      capEMinor,
      phiMinorPpm: SKYREY_TESTNET_V3_PHI_MINOR_PPM,
      emissionDelayBlocks: SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS,
      challengeWindowBlocks: SKYREY_TESTNET_V3_CHALLENGE_WINDOW_BLOCKS,
      blocksPerEpoch: 0n,
    });
  }
  if (parameterSetVersion === SKYREY_TESTNET_PARAMETER_SET_VERSION_V3) {
    return Object.freeze({
      capEMinor,
      phiMinorPpm: SKYREY_TESTNET_V3_PHI_MINOR_PPM,
      emissionDelayBlocks: SKYREY_TESTNET_V3_EMISSION_DELAY_BLOCKS,
      challengeWindowBlocks: SKYREY_TESTNET_V3_QUAL_CHALLENGE_WINDOW_BLOCKS,
      blocksPerEpoch: SKYREY_TESTNET_V3_BLOCKS_PER_EPOCH,
    });
  }
  throw new TypeError('unauthorized parameter set');
}