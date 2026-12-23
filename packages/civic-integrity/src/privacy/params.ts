/** Wave 7 privacy-plane parameter sets (off consensus; CIP cross-cutting layer X). */

export const SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1 = Object.freeze({
  parameterSetId: 'skyrey.privacy.dp.params.testnet.v1',
  /** Per-aggregate-release ε limit in Q32.32 (1.0 → 2^32). */
  defaultEpsilonLimitQ32: 4_294_967_296n,
  /** Lifetime ε cap per dataset/purpose (sequential composition). */
  lifetimeEpsilonLimitQ32: 42_949_672_960n,
  /** Maximum number of published aggregate releases per dataset / purpose per epoch. */
  maxReleasesPerEpoch: 32,
  /** Cells with true count below this threshold are suppressed (no release, no budget spent). */
  suppressionThresholdK: 10,
  /** Exact discrete Laplace (privacy/dp.ts) over sealed per-epoch seeds; off consensus. */
  noiseEngine: 'EXACT_DISCRETE_LAPLACE_CKS2020',
} as const);

export type SkyReyPrivacyDpParameterSet = Readonly<{
  readonly parameterSetId: string;
  readonly defaultEpsilonLimitQ32: bigint;
  readonly lifetimeEpsilonLimitQ32: bigint;
  readonly maxReleasesPerEpoch: number;
  readonly suppressionThresholdK: number;
  readonly noiseEngine: string;
}>;