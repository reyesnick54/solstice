import type { AgentCapabilityManifest, AgentCapabilityManifestPublic, AgentDiscoveryQuery } from './types.ts';
import { publicDiscoverableManifest, verifyAgentCapabilityManifest } from './manifest.ts';

export type AgentCapabilityDiscoveryRegistry = {
  readonly list: () => readonly AgentCapabilityManifest[];
  readonly getByAgentRef: (agentRef: string) => AgentCapabilityManifest | null;
};

export type AgentCapabilityDiscovery = {
  readonly search: (
    query: AgentDiscoveryQuery,
    ctx: { readonly nowUtc: string; readonly manifestSecrets: ReadonlyMap<string, string> },
  ) => readonly AgentCapabilityManifestPublic[];
};

function matchesQuery(manifest: AgentCapabilityManifestPublic, query: AgentDiscoveryQuery): boolean {
  if (query.serviceCategory && !manifest.serviceCategories.includes(query.serviceCategory)) {
    return false;
  }
  if (
    query.verifiedCapabilityRef &&
    !manifest.economicCapabilityRefs.includes(query.verifiedCapabilityRef)
  ) {
    return false;
  }
  if (query.jurisdiction && !manifest.authorizedJurisdictions.includes(query.jurisdiction)) {
    return false;
  }
  if (query.availability && manifest.serviceAvailability !== query.availability) {
    return false;
  }
  if (query.institutionalQualification) {
    if (!manifest.verificationCredentialRefs.includes(query.institutionalQualification)) {
      return false;
    }
  }
  if (query.requiredSecurityCharacteristics?.length) {
    for (const required of query.requiredSecurityCharacteristics) {
      if (!manifest.capabilityLimitationRefs.some((row) => row.includes(required))) {
        return false;
      }
    }
  }
  if (
    query.authorizedCommercialRelationship &&
    !manifest.commercialInteractionTypes.includes(query.authorizedCommercialRelationship)
  ) {
    return false;
  }
  return manifest.revocationStatus === 'ACTIVE';
}

export function createAgentCapabilityDiscovery(registry: AgentCapabilityDiscoveryRegistry): AgentCapabilityDiscovery {
  return Object.freeze({
    search(query, ctx) {
      const results: AgentCapabilityManifestPublic[] = [];
      for (const manifest of registry.list()) {
        const secret = ctx.manifestSecrets.get(manifest.agentIdentityRef);
        if (!secret) {
          continue;
        }
        const verified = verifyAgentCapabilityManifest(publicDiscoverableManifest(manifest), secret, ctx.nowUtc);
        if (!verified.ok) {
          continue;
        }
        const pub = publicDiscoverableManifest(manifest);
        if (matchesQuery(pub, query)) {
          results.push(pub);
        }
      }
      return Object.freeze(results);
    },
  });
}