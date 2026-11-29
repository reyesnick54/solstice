import type { AgentCapabilityManifest, CommercialQuote, OfferEvaluationCriteria, PrincipalReservationPrice } from './types.ts';
import { attachPrivateOperationalFields, signAgentCapabilityManifest } from './manifest.ts';
import { signCommercialQuote } from './quotes.ts';
import { createNegotiationSession } from './session.ts';

export const NEGOTIATION_FIXTURE_NOW = '2026-11-29T12:00:00.000Z';
export const NEGOTIATION_FIXTURE_DEADLINE = '2026-11-30T12:00:00.000Z';
export const CORPORATE_BUYER_AGENT = 'agent:corp-gpu-buyer';
export const CORPORATE_PRINCIPAL = 'principal:corp-acme';
export const CORPORATE_BUDGET_MINOR = 50_000_00n;

const PROVIDER_SECRETS: Record<string, string> = {
  'agent:gpu-provider-alpha': 'secret-alpha',
  'agent:gpu-provider-beta': 'secret-beta',
  'agent:gpu-provider-gamma': 'secret-gamma',
  'agent:gpu-provider-delta': 'secret-delta',
  'agent:gpu-provider-epsilon': 'secret-epsilon',
  'agent:gpu-provider-unauthorized': 'secret-bad',
  [CORPORATE_BUYER_AGENT]: 'secret-buyer',
};

export const PROVIDER_REFS = [
  'agent:gpu-provider-alpha',
  'agent:gpu-provider-beta',
  'agent:gpu-provider-gamma',
  'agent:gpu-provider-delta',
  'agent:gpu-provider-epsilon',
] as const;

function baseProviderManifest(agentRef: string, priceTier: number): AgentCapabilityManifest {
  const pub = signAgentCapabilityManifest(
    {
      manifestId: `manifest:${agentRef}`,
      manifestVersion: '1',
      agentIdentityRef: agentRef,
      controllingPrincipalRef: `principal:${agentRef}`,
      operatorIdentityRef: `operator:${agentRef}`,
      serviceCategories: ['COMPUTE_GPU'],
      economicCapabilityRefs: [`cap:gpu-a100:${agentRef}`],
      communicationProtocols: ['NEXUS_EMP', 'NEXUS_RELAY'],
      commercialInteractionTypes: ['B2B_COMMERCIAL'],
      authorizedJurisdictions: ['US'],
      serviceAvailability: 'AVAILABLE',
      verificationCredentialRefs: ['cred:sim-qualified'],
      capabilityLimitationRefs: ['limit:simulation-only', 'sec:soc2-sim'],
      manifestExpiresAt: '2026-12-31T00:00:00.000Z',
      revocationStatus: 'ACTIVE',
    },
    PROVIDER_SECRETS[agentRef] ?? 'unknown',
  );
  return attachPrivateOperationalFields(pub, {
    internalMandateRef: `mandate-private:${agentRef}`,
    modelCredentialRefs: [`model-cred:${agentRef}`],
    customerBudgetRefs: [`budget-hidden:${priceTier}`],
    institutionalRestrictedDataRefs: [],
  });
}

export function simulationProviderManifests(): readonly AgentCapabilityManifest[] {
  return Object.freeze(PROVIDER_REFS.map((ref, idx) => baseProviderManifest(ref, idx + 1)));
}

export function simulationUnauthorizedProvider(): AgentCapabilityManifest {
  return baseProviderManifest('agent:gpu-provider-unauthorized', 99);
}

export function simulationManifestSecrets(): ReadonlyMap<string, string> {
  return new Map(Object.entries(PROVIDER_SECRETS));
}

export function simulationCorporateNegotiationSession() {
  return createNegotiationSession({
    sessionId: 'neg_session_gpu_001',
    requestingAgentRef: CORPORATE_BUYER_AGENT,
    respondingAgentRefs: [...PROVIDER_REFS],
    controllingPrincipalRefs: [CORPORATE_PRINCIPAL],
    commercialObjective: 'Acquire 80 GPU-hours A100 capacity for batch inference',
    requestedService: 'COMPUTE_GPU',
    requiredPerformanceCriteria: ['A100', '80gpuh', 'US_REGION'],
    permittedBudgetMinor: CORPORATE_BUDGET_MINOR,
    permittedCurrencies: ['USD'],
    authorizedCounterpartyRefs: [...PROVIDER_REFS],
    negotiationConstraints: ['NO_PROHIBITED_JURISDICTION'],
    negotiationDeadline: NEGOTIATION_FIXTURE_DEADLINE,
    maxNegotiationRounds: 6,
    requiredApprovalRefs: ['approval:corp-treasury'],
    createdAt: NEGOTIATION_FIXTURE_NOW,
  });
}

export function simulationReservationPrice(): PrincipalReservationPrice {
  return Object.freeze({
    sessionId: 'neg_session_gpu_001',
    maxWillingnessToPayMinor: 48_000_00n,
    currency: 'USD',
  });
}

export function simulationEvaluationCriteria(): OfferEvaluationCriteria {
  return Object.freeze({
    maxTotalCostMinor: CORPORATE_BUDGET_MINOR,
    minServiceQualityScore: 0.5,
    maxDeliveryHours: 72,
    minProviderReliability: 0.5,
    requiredSecurityCharacteristics: ['sec:soc2-sim'],
    minCapacityUnits: 80,
    maxContractualRiskScore: 0.8,
    maxSettlementRiskScore: 0.8,
    maxCounterpartyConcentration: 0.6,
  });
}

export function simulationGpuQuotes(nowUtc: string): readonly CommercialQuote[] {
  const prices = [42_000_00n, 44_500_00n, 47_000_00n, 49_500_00n, 52_000_00n];
  return Object.freeze(
    PROVIDER_REFS.map((providerRef, idx) =>
      signCommercialQuote(
        {
          quoteId: `quote_${idx + 1}`,
          providerAgentRef: providerRef,
          serviceCapabilityRef: `cap:gpu-a100:${providerRef}`,
          priceMinor: prices[idx]!,
          currency: 'USD',
          availableCapacity: '96',
          deliverySchedule: `${24 + idx * 6}h`,
          quoteExpiresAt: NEGOTIATION_FIXTURE_DEADLINE,
          contractualConditionRefs: ['term:sla-99', 'term:sim-only'],
          requiredEvidenceRefs: ['evidence:capacity-attestation'],
        },
        PROVIDER_SECRETS[providerRef]!,
      ),
    ),
  );
}

export function tamperedGpuQuote(base: CommercialQuote): CommercialQuote {
  return Object.freeze({
    ...base,
    priceMinor: base.priceMinor - 5_000_00n,
    signatureHex: '00'.repeat(32),
  });
}

export function fraudulentManifestCopy(manifest: AgentCapabilityManifest): AgentCapabilityManifest {
  const pub = { ...manifest, signatureHex: 'bad-signature' };
  return Object.freeze(pub);
}