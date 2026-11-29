import type { AgentCapabilityDiscoveryRegistry } from './discovery.ts';
import { createAgentCapabilityDiscovery } from './discovery.ts';
import { publicDiscoverableManifest } from './manifest.ts';
import { collectVerifiedQuotes } from './quotes.ts';
import { runNegotiationStrategy } from './strategies.ts';
import {
  createHeliosNegotiationStrategyPort,
  explainCommercialRecommendation,
  heliosCannotAuthorizeFinancialExecution,
} from './helios-strategy.ts';
import { buildSignedOfferPeiMaterial, commercialOfferToEconomicTerms } from './pei-bridge.ts';
import { createSimulationAtlasFirewallPort, escalateWhenExceedsMandate } from './firewall.ts';
import { recordNegotiationDecisionEvidence, replayNegotiationDecision } from './audit.ts';
import { computeNegotiationMetrics, baselinePriceFromQuotes } from './metrics.ts';
import { requireConflictDisclosure } from './conflict.ts';
import { assertReservationPriceNotInPayload } from './session.ts';
import { buildNegotiationMessagePayload } from './messages.ts';
import type { PrincipalReservationPrice, ScoredCommercialOffer } from './types.ts';
import {
  simulationCorporateNegotiationSession,
  simulationEvaluationCriteria,
  simulationGpuQuotes,
  simulationManifestSecrets,
  simulationProviderManifests,
  simulationReservationPrice,
  NEGOTIATION_FIXTURE_NOW,
  PROVIDER_REFS,
} from './fixtures.ts';

export type GpuNegotiationSimulationResult = {
  readonly discoveredProviders: number;
  readonly verifiedQuotes: number;
  readonly selected: ScoredCommercialOffer | null;
  readonly recommendation: string;
  readonly peiMaterial: ReturnType<typeof buildSignedOfferPeiMaterial> | null;
  readonly requiresAuthorization: true;
  readonly metrics: ReturnType<typeof computeNegotiationMetrics>;
  readonly decisionEvidence: ReturnType<typeof recordNegotiationDecisionEvidence>;
  readonly replayDigest: string;
  readonly authorizationEscalationRequired: boolean;
};

export function runGpuComputeNegotiationSimulation(input?: {
  readonly registry?: AgentCapabilityDiscoveryRegistry;
  readonly reservation?: PrincipalReservationPrice;
}): GpuNegotiationSimulationResult {
  const manifests = simulationProviderManifests();
  const registry =
    input?.registry ??
    Object.freeze({
      list: () => manifests,
      getByAgentRef: (agentRef) => manifests.find((m) => m.agentIdentityRef === agentRef) ?? null,
    });
  const discovery = createAgentCapabilityDiscovery(registry);
  const secrets = simulationManifestSecrets();
  const discovered = discovery.search(
    { serviceCategory: 'COMPUTE_GPU', jurisdiction: 'US', availability: 'AVAILABLE' },
    { nowUtc: NEGOTIATION_FIXTURE_NOW, manifestSecrets: secrets },
  );
  const session = simulationCorporateNegotiationSession();
  const quotes = simulationGpuQuotes(NEGOTIATION_FIXTURE_NOW);
  const manifestsByAgent = new Map(manifests.map((m) => [m.agentIdentityRef, publicDiscoverableManifest(m)]));
  const verified = collectVerifiedQuotes({
    quotes,
    nowUtc: NEGOTIATION_FIXTURE_NOW,
    manifestSecrets: secrets,
    manifestsByAgent,
  });
  const strategy = runNegotiationStrategy({
    strategyId: 'COMPETITIVE_RFQ',
    session,
    quotes: verified.verified,
    criteria: simulationEvaluationCriteria(),
  });
  const helios = createHeliosNegotiationStrategyPort();
  const heliosView = helios.compareOffers({
    offers: strategy.offers,
    criteria: simulationEvaluationCriteria(),
    sanitizedObjective: session.commercialObjective,
  });
  const selected = strategy.preferred;
  const reservation = input?.reservation ?? simulationReservationPrice();
  const outboundPayload = buildNegotiationMessagePayload({
    negotiationKind: 'QUOTE_RESPONSE',
    sessionId: session.sessionId,
    round: 1,
    commitmentPhase: 'INDICATIVE_QUOTATION',
    bodyUtf8: 'Indicative GPU capacity quote',
    structuredFields: { visibleBudgetMinor: session.permittedBudgetMinor.toString() },
  });
  if (!assertReservationPriceNotInPayload(outboundPayload.structuredFields, reservation.maxWillingnessToPayMinor)) {
    throw new Error('reservation price leak');
  }
  const conflict = requireConflictDisclosure({
    disclosingAgentRef: session.requestingAgentRef,
    selectedOffer: selected,
    disclosure: null,
    affiliatedProviderRefs: [],
  });
  if (!conflict.ok) {
    throw new Error(conflict.refusalCode ?? 'conflict');
  }
  void heliosCannotAuthorizeFinancialExecution();
  const firewall = createSimulationAtlasFirewallPort();
  let authorizationEscalationRequired = false;
  if (selected) {
    const escalation = escalateWhenExceedsMandate({
      session,
      amountMinor: selected.quote.priceMinor,
      mandateTransactionLimitMinor: 45_000_00n,
      firewall,
      counterpartyRef: selected.quote.providerAgentRef,
    });
    authorizationEscalationRequired = escalation.requiresEscalation;
  }
  const peiMaterial =
    selected && heliosView.rankedQuoteIds.length > 0
      ? buildSignedOfferPeiMaterial({
          offer: selected,
          economicMessageRef: `emsg:${session.sessionId}`,
          terms: commercialOfferToEconomicTerms(selected, session.negotiationDeadline),
          hidingSalt: 'sim-salt-gpu',
        })
      : null;
  const evidence = recordNegotiationDecisionEvidence({
    sessionId: session.sessionId,
    modelVersion: 'helios-sim-1',
    policyVersion: 'atlas-firewall-sim',
    selected,
    strategyId: 'COMPETITIVE_RFQ',
    inputs: {
      providers: [...PROVIDER_REFS],
      discovered: String(discovered.length),
      verifiedQuotes: String(verified.verified.length),
    },
    decisionAt: NEGOTIATION_FIXTURE_NOW,
  });
  const metrics = computeNegotiationMetrics({
    quotesRequested: PROVIDER_REFS.length,
    quotesReceived: verified.verified.length,
    baselinePriceMinor: baselinePriceFromQuotes(quotes),
    selected,
    offers: strategy.offers,
    authorizationOutcome: authorizationEscalationRequired ? 'ESCALATED' : 'PENDING',
    computationalCostUnits: 120,
    completed: selected !== null,
  });
  return Object.freeze({
    discoveredProviders: discovered.length,
    verifiedQuotes: verified.verified.length,
    selected,
    recommendation: explainCommercialRecommendation({
      offers: strategy.offers,
      selected,
      heliosRationale: heliosView.rationale,
    }),
    peiMaterial,
    requiresAuthorization: true as const,
    metrics,
    decisionEvidence: evidence,
    replayDigest: replayNegotiationDecision(evidence),
    authorizationEscalationRequired,
  });
}