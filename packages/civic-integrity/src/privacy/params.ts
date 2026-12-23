/** Wave 7 privacy-plane parameter sets (off consensus; CIP cross-cutting layer X). */

export const SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1 = Object.freeze({
  parameterSetId: 'skyrey.privacy.dp.params.testnet.v1',
  /** Per-aggregate-release ε limit in Q32.32 (1.0 → 2^32). */
  defaultEpsilonLimitQ32: 4_294_967_296n,
  /** Lifetime ε cap per dataset/purpose (sequential composition). */
  lifetimeEpsilonLimitQ32: 42_949_672_960n,
  /** Maximum number of published aggregate releases per dataset / purpose per epoch. */
  maxReleasesPerEpoch: 32,
  /** Cells with true count below this threshold are suppressed (no release). */
  suppressionThresholdK: 10,
  /** DP noise draws use sealed seeds; OpenDP worker is off-consensus (ADR-0054 row 7). */
  noiseEngine: 'OPENDP_OFF_CONSENSUS_PLACEHOLDER',
} as const);

export type SkyReyPrivacyDpParameterSet = typeof SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1;