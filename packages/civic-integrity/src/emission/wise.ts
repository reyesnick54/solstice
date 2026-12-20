/**
 * Re-exports canonical WISE from `@solstice/sunrey-chain` (single TypeScript implementation).
 */
export {
  compareAsciiEpochLabels,
  Q32_SCALE,
  SKYREY_TESTNET_EMISSION_PARAMS_V2,
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  validateAsciiEpochLabel,
  wiseEmissionTotal,
  wiseSplit,
  wiseSplitForParameterSet,
  wiseSplitLegacyV2,
  workMinorToWQ32,
  wQ32ToWorkMinor,
  WISE_PHI_SCALE_PPM,
  type WiseContributionShare,
  type WiseParameterSet,
} from '@solstice/sunrey-chain/native-assets/wise';