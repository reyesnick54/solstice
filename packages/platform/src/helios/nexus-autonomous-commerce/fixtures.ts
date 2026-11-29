import { asUtcInstant } from '@solstice/domain';

import { ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR } from './constants.ts';
import type {
  CommercialMandate,
  CommercialQuotation,
  DiscoverableServiceCategory,
  HeliosEconomicParticipantProfile,
  NegotiationPreferences,
} from './types.ts';
import type { DiscoveredOpportunity } from './discovery.ts';

export const FIXTURE_NOW = asUtcInstant('2026-11-29T15:00:00.000Z');
export const FIXTURE_DEADLINE = asUtcInstant('2026-12-05T00:00:00.000Z');

export const FIXTURE_ENTERPRISE_PRINCIPAL = 'principal:enterprise-sim-corp';
export const FIXTURE_HELIOS_AGENT = 'agent:helios-procurement-sim';

export const FIXTURE_GPU_PROVIDERS = [
  'agent:gpu-nexus-alpha',
  'agent:gpu-nexus-beta',
  'agent:gpu-nexus-gamma',
] as const;

export function fixtureParticipantProfile(): HeliosEconomicParticipantProfile {
  return Object.freeze({
    agentIdentityRef: FIXTURE_HELIOS_AGENT,
    controllingPrincipalRef: FIXTURE_ENTERPRISE_PRINCIPAL,
    communicationIdentityRef: 'nexus-comm:helios-procurement-sim',
    permittedServiceCategories: ['COMPUTE_RESOURCE', 'PRODUCTIVE_CAPACITY'] as readonly DiscoverableServiceCategory[],
    permittedCounterpartyRefs: [...FIXTURE_GPU_PROVIDERS],
    commercialObjectives: ['Procure GPU compute for enterprise batch workloads'],
    approvedFinancialLimits: Object.freeze({ USD: ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR }),
    authorizedNegotiationCapabilities: ['RFQ', 'BOUNDED_COUNTEROFFER', 'MULTI_ATTRIBUTE_EVAL'],
    authorizedInformationAccess: ['PUBLIC_OFFER', 'VERIFIED_QUOTE'],
    relevantJurisdictions: ['US'],
    requiredApprovals: ['PRINCIPAL_CONTRACT_APPROVAL', 'SETTLEMENT_AUTHORIZATION'],
    credentialExpiresAt: asUtcInstant('2027-01-01T00:00:00.000Z'),
    revocationStatus: 'ACTIVE',
  });
}

export function fixtureNegotiationPreferences(): NegotiationPreferences {
  return Object.freeze({
    maximumApprovedExpenditureMinor: ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR,
    minimumServiceQualityScore: 0.7,
    requiredDeliveryDeadline: FIXTURE_DEADLINE,
    preferredProviderRefs: ['agent:gpu-nexus-beta'],
    restrictedCounterpartyRefs: ['agent:gpu-nexus-blocked'],
    requiredSecurityQualificationRefs: ['sec:soc2-sim'],
    commercialRiskTolerance: 'MEDIUM',
  });
}

export function fixtureCommercialMandate(): CommercialMandate {
  return Object.freeze({
    mandateId: 'mandate:enterprise-gpu-001',
    principalRef: FIXTURE_ENTERPRISE_PRINCIPAL,
    agentRef: FIXTURE_HELIOS_AGENT,
    kind: 'SINGLE_USE',
    aggregateSpendingLimitMinor: ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR,
    maxContractDurationHours: 168,
    permittedCounterpartyRefs: [...FIXTURE_GPU_PROVIDERS],
    resourceScopeRef: 'scope:gpu-a100',
    escalationThresholdMinor: ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR,
    expiresAt: asUtcInstant('2026-12-31T00:00:00.000Z'),
    revoked: false,
  });
}

export function fixtureDiscoveryCatalog(): readonly DiscoveredOpportunity[] {
  return Object.freeze(
    FIXTURE_GPU_PROVIDERS.map((ref, idx) =>
      Object.freeze({
        opportunityId: `opp:${ref}`,
        providerIdentityRef: ref,
        serviceCategory: 'COMPUTE_RESOURCE' as const,
        headline: `A100 GPU capacity tier ${idx + 1}`,
        eligible: true,
      }),
    ),
  );
}

export function fixtureGpuQuotations(): readonly CommercialQuotation[] {
  return Object.freeze([
    {
      quoteId: 'quote:alpha',
      providerRef: 'agent:gpu-nexus-alpha',
      priceMinor: 980_00n,
      currency: 'USD',
      deliveryHours: 48,
      qualityScore: 0.82,
      signatureValid: true,
    },
    {
      quoteId: 'quote:beta',
      providerRef: 'agent:gpu-nexus-beta',
      priceMinor: 920_00n,
      currency: 'USD',
      deliveryHours: 36,
      qualityScore: 0.88,
      signatureValid: true,
    },
    {
      quoteId: 'quote:gamma',
      providerRef: 'agent:gpu-nexus-gamma',
      priceMinor: 1_050_00n,
      currency: 'USD',
      deliveryHours: 24,
      qualityScore: 0.91,
      signatureValid: true,
    },
    {
      quoteId: 'quote:fraud',
      providerRef: 'agent:gpu-nexus-gamma',
      priceMinor: 100_00n,
      currency: 'USD',
      deliveryHours: 1,
      qualityScore: 0.99,
      signatureValid: false,
    },
  ]);
}

export function createInMemoryNexusPorts(): import('./ports.ts').NexusAutonomousCommercePorts {
  const quotes = fixtureGpuQuotations();
  return Object.freeze({
    async requestQuotations({ providerRefs }) {
      return quotes.filter((q) => providerRefs.includes(q.providerRef) && q.signatureValid);
    },
    async verifyDeliveryEvidence({ attestationRef }) {
      return {
        valid: attestationRef.startsWith('attest:valid'),
        qualityScore: attestationRef.startsWith('attest:valid') ? 0.9 : 0.1,
      };
    },
    async reserveProductiveCapacity() {
      return { reserved: true, reservationRef: 'res:gpu-sim-001' };
    },
    async recommendPrismSettlement() {
      return { recommendationRef: 'prism:reco-sim', atlasConditional: true };
    },
    async issueVerifiedEconomicReceipt({ transactionRef }) {
      return { verRef: `ver:${transactionRef}` };
    },
    async atlasFinancialFirewallCheck({ amountMinor }) {
      if (amountMinor > ENTERPRISE_GPU_PROCUREMENT_BUDGET_MINOR) {
        return { permitted: false, code: 'ATLAS_BUDGET_EXCEEDED' };
      }
      return { permitted: true };
    },
    async submitPeiProposal({ terms }) {
      return { peiRef: `pei:${terms.termsId}` };
    },
  });
}