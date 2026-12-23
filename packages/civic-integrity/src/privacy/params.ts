/** Wave 7 privacy-plane parameter sets (off consensus; CIP cross-cutting layer X). */

export const SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1 = Object.freeze({
  parameterSetId: 'skyrey.privacy.dp.params.testnet.v1',
  /** Per-aggregate-release ε limit in Q32.32 (1.0 → 2^32). */
  defaultEpsilonLimitQ32: 4_294_967_296n,
  /** Maximum number of published aggregate releases per dataset / purpose per epoch. */
  maxReleasesPerEpoch: 32,
  /** Exact discrete Laplace (privacy/dp.ts) over sealed per-epoch seeds; off consensus. */
  noiseEngine: 'EXACT_DISCRETE_LAPLACE_CKS2020',
} as const);

export type SkyReyPrivacyDpParameterSet = typeof SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1;