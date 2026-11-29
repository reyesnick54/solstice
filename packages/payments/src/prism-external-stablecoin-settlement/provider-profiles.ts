import type { StablecoinSettlementProviderProfile } from './types.ts';

/**
 * Evaluation-oriented provider profiles. No live API base URLs or certification claims.
 */
export const STABLECOIN_PROVIDER_PROFILES: readonly StablecoinSettlementProviderProfile[] = Object.freeze([
  Object.freeze({
    profileId: 'profile-circle-evaluation',
    displayName: 'Circle (evaluation profile — simulation)',
    kind: 'EVALUATION_PROFILE' as const,
    railId: 'prism-sim-stablecoin-fiat-bridge',
    supportedProviderIds: Object.freeze(['prism-stablecoin-sim-circle', 'prism-settlement-sim']),
    jurisdictions: Object.freeze(['US', 'GB', 'IE', 'DE', 'FR']),
    certificationClaimed: false as const,
    liveConnectivity: false as const,
    notes:
      'Institutional stablecoin infrastructure candidate. Simulation stub only; no Circle API connectivity.',
  }),
  Object.freeze({
    profileId: 'profile-bridge-evaluation',
    displayName: 'Bridge (evaluation profile — simulation)',
    kind: 'EVALUATION_PROFILE' as const,
    railId: null,
    supportedProviderIds: Object.freeze(['prism-stablecoin-sim-bridge']),
    jurisdictions: Object.freeze(['US']),
    certificationClaimed: false as const,
    liveConnectivity: false as const,
    notes: 'Cross-border fiat-stablecoin bridge candidate. Interface stub pending verified specifications.',
  }),
  Object.freeze({
    profileId: 'profile-bvnk-evaluation',
    displayName: 'BVNK (evaluation profile — simulation)',
    kind: 'EVALUATION_PROFILE' as const,
    railId: null,
    supportedProviderIds: Object.freeze(['prism-stablecoin-sim-bvnk']),
    jurisdictions: Object.freeze(['AE', 'GB']),
    certificationClaimed: false as const,
    liveConnectivity: false as const,
    notes: 'Institutional payment and stablecoin treasury candidate. Simulation stub only.',
  }),
]);

export function profileForProvider(providerId: string): StablecoinSettlementProviderProfile | null {
  return STABLECOIN_PROVIDER_PROFILES.find((row) => row.supportedProviderIds.includes(providerId)) ?? null;
}