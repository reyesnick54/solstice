export {
  Q32_SCALE,
  WISE_PHI_SCALE_PPM,
  wiseEmissionTotal,
  wiseSplit,
  workMinorToWQ32,
  wQ32ToWorkMinor,
  type WiseContributionShare,
  type WiseParameterSet,
} from './wise.ts';

export const SKYREY_TESTNET_EMISSION_PARAMS_V2 = Object.freeze({
  parameterSetVersion: 'skyrey.emission.params.testnet.v2',
  capEMinor: 10_000_000_000_000n,
  phiMinorPpm: 500_000n,
  emissionDelayBlocks: 1n,
} as const);