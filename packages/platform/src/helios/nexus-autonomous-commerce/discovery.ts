import type { UtcInstant } from '@solstice/domain';

import type { DiscoverableServiceCategory, EconomicOpportunityRef, HeliosEconomicParticipantProfile } from './types.ts';

export type DiscoveryQuery = {
  readonly serviceCategory: DiscoverableServiceCategory;
  readonly jurisdiction: string;
  readonly objectiveKeywords: readonly string[];
};

export type DiscoveredOpportunity = EconomicOpportunityRef & {
  readonly headline: string;
  readonly eligible: boolean;
};

export class EconomicOpportunityDiscoveryEngine {
  private readonly catalog: readonly DiscoveredOpportunity[];

  constructor(catalog: readonly DiscoveredOpportunity[]) {
    this.catalog = Object.freeze([...catalog]);
  }

  discover(
    query: DiscoveryQuery,
    profile: HeliosEconomicParticipantProfile,
    nowUtc: UtcInstant,
  ): readonly DiscoveredOpportunity[] {
    if (profile.credentialExpiresAt <= nowUtc || profile.revocationStatus !== 'ACTIVE') {
      return Object.freeze([]);
    }
    if (!profile.permittedServiceCategories.includes(query.serviceCategory)) {
      return Object.freeze([]);
    }
    return Object.freeze(
      this.catalog.filter((row) => {
        if (row.serviceCategory !== query.serviceCategory) {
          return false;
        }
        if (
          profile.permittedCounterpartyRefs.length > 0 &&
          !profile.permittedCounterpartyRefs.includes(row.providerIdentityRef)
        ) {
          return false;
        }
        return row.eligible;
      }),
    );
  }
}