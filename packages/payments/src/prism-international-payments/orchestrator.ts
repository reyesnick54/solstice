import type { Clock } from '../../../config/src/clock.ts';
import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import { handleRouteFailover } from '../prism-route-optimizer/failover.ts';
import { createSimulationHeliosRoutePort } from '../prism-route-optimizer/helios.ts';
import { recommendationAuthorizationFingerprint } from '../prism-route-optimizer/optimizer.ts';
import { ROUTE_OPTIMIZATION_PREFERENCES } from '../prism-route-optimizer/taxonomy.ts';
import { corridorSimulatorKey, internationalSimulationGraph } from './simulator.ts';
import {
  INTERNATIONAL_PAYMENT_ORCHESTRATION_SCHEMA,
  PRISM_INTERNATIONAL_PAYMENTS_POSTURE,
} from './constants.ts';
import { evaluateCorridorCompliance } from './compliance.ts';
import {
  createInternationalPaymentCorridorRegistry,
  findInternationalCorridor,
} from './corridor-registry.ts';
import { buildMultiLegFxExecutionPlan } from './fx-plan.ts';
import { optimizeInternationalPaymentRoute } from './route-bridge.ts';
import { calculateDeterministicTotalCost, buildDestinationAmountDisclosure } from './pricing.ts';
import { assessInternationalFxRisk } from './risk-controls.ts';
import { bindInternationalPaymentToEscAndAsc } from './settlement-integration.ts';
import type { InternationalPaymentOrchestrationRecord, InternationalPaymentIntent } from './types.ts';
import { INTERNATIONAL_PAYMENT_STATUSES } from './taxonomy.ts';
import { InMemoryInternationalPaymentStore, type InternationalPaymentStore } from './store.ts';
import { intentIsExpired } from './intent.ts';

export type PrismInternationalPaymentsService = {
  readonly store: InternationalPaymentStore;
  readonly posture: typeof PRISM_INTERNATIONAL_PAYMENTS_POSTURE;
  beginPayment(input: {
    readonly idempotencyKey: string;
    readonly intent: InternationalPaymentIntent;
    readonly corridorId: string;
  }): InternationalPaymentOrchestrationRecord;
  authorizePayment(orchestrationId: string, authorizationRef: string): InternationalPaymentOrchestrationRecord;
  planAndQuote(orchestrationId: string): InternationalPaymentOrchestrationRecord;
  attemptFailover(orchestrationId: string, unavailablePathId: string): {
    readonly record: InternationalPaymentOrchestrationRecord;
    readonly outcome: string;
  };
  recordExternalNotification(orchestrationId: string, fingerprint: string): InternationalPaymentOrchestrationRecord;
  attemptBeneficiaryUpdate(orchestrationId: string): { readonly permitted: false; readonly reason: string };
  markCompleted(orchestrationId: string): InternationalPaymentOrchestrationRecord;
};

export function createPrismInternationalPaymentsService(input: {
  readonly clock: Clock;
  readonly store?: InternationalPaymentStore;
}): PrismInternationalPaymentsService {
  const store = input.store ?? new InMemoryInternationalPaymentStore();
  const registry = createInternationalPaymentCorridorRegistry();

  function orchestrationIdFor(idempotencyKey: string): string {
    return commitCanonical({
      domain: INTERNATIONAL_PAYMENT_ORCHESTRATION_SCHEMA,
      idempotencyKey,
    });
  }

  function touch(record: InternationalPaymentOrchestrationRecord): InternationalPaymentOrchestrationRecord {
    const next = Object.freeze({
      ...record,
      updatedAt: input.clock.now(),
    });
    return store.put(next);
  }

  return Object.freeze({
    store,
    posture: PRISM_INTERNATIONAL_PAYMENTS_POSTURE,

    beginPayment(beginInput) {
      const existing = store.getByIdempotencyKey(beginInput.idempotencyKey);
      if (existing) return existing;

      const corridor = findInternationalCorridor(registry, beginInput.corridorId);
      if (!corridor) {
        const rejected = Object.freeze({
          orchestrationId: orchestrationIdFor(beginInput.idempotencyKey),
          idempotencyKey: beginInput.idempotencyKey,
          intent: beginInput.intent,
          corridorId: beginInput.corridorId,
          status: INTERNATIONAL_PAYMENT_STATUSES.REJECTED,
          routeRecommendation: null,
          fxPlan: null,
          costBreakdown: null,
          destinationDisclosure: null,
          escCapsuleCommitmentId: null,
          ascCertificateRef: null,
          externalNotificationFingerprints: Object.freeze([]),
          executionLocked: false,
          beneficiaryLocked: false,
          createdAt: input.clock.now(),
          updatedAt: input.clock.now(),
        } satisfies InternationalPaymentOrchestrationRecord);
        return store.put(rejected);
      }

      const compliance = evaluateCorridorCompliance(corridor, beginInput.intent);
      const record = Object.freeze({
        orchestrationId: orchestrationIdFor(beginInput.idempotencyKey),
        idempotencyKey: beginInput.idempotencyKey,
        intent: beginInput.intent,
        corridorId: beginInput.corridorId,
        status: compliance.permitted
          ? INTERNATIONAL_PAYMENT_STATUSES.PENDING
          : INTERNATIONAL_PAYMENT_STATUSES.REJECTED,
        routeRecommendation: null,
        fxPlan: null,
        costBreakdown: null,
        destinationDisclosure: null,
        escCapsuleCommitmentId: null,
        ascCertificateRef: null,
        externalNotificationFingerprints: Object.freeze([]),
        executionLocked: false,
        beneficiaryLocked: false,
        createdAt: input.clock.now(),
        updatedAt: input.clock.now(),
      } satisfies InternationalPaymentOrchestrationRecord);
      return store.put(record);
    },

    authorizePayment(orchestrationId, authorizationRef) {
      const record = store.get(orchestrationId);
      if (!record) throw new Error('not_found');
      const intent = Object.freeze({
        ...record.intent,
        authorizationRef,
      });
      return touch(
        Object.freeze({
          ...record,
          intent,
          beneficiaryLocked: true,
          executionLocked: false,
        }),
      );
    },

    planAndQuote(orchestrationId) {
      const record = store.get(orchestrationId);
      if (!record) throw new Error('not_found');
      if (record.status === INTERNATIONAL_PAYMENT_STATUSES.REJECTED) return record;
      if (intentIsExpired(record.intent, input.clock.now())) {
        return touch(
          Object.freeze({
            ...record,
            status: INTERNATIONAL_PAYMENT_STATUSES.REJECTED,
          }),
        );
      }
      const corridor = findInternationalCorridor(registry, record.corridorId);
      if (!corridor) throw new Error('corridor_missing');

      const routeResult = optimizeInternationalPaymentRoute({
        corridor,
        intent: record.intent,
        now: input.clock.now(),
      });
      const recommendation = routeResult.recommendation;
      const risk = assessInternationalFxRisk({
        recommendation,
        fxPlan: null,
        now: input.clock.now(),
      });
      if (risk.blocked || !recommendation) {
        return touch(
          Object.freeze({
            ...record,
            status: INTERNATIONAL_PAYMENT_STATUSES.REJECTED,
            routeRecommendation: recommendation,
          }),
        );
      }
      const edges = recommendation.recommendedPath.edges;
      const fxPlan = buildMultiLegFxExecutionPlan({
        corridorId: record.corridorId,
        edges,
        createdAt: input.clock.now(),
      });
      const costBreakdown = calculateDeterministicTotalCost(edges, record.intent.sourceCurrency);
      if (costBreakdown.totalDisclosedFeesMinor > record.intent.maximumFeesMinor) {
        return touch(
          Object.freeze({
            ...record,
            status: INTERNATIONAL_PAYMENT_STATUSES.REJECTED,
            routeRecommendation: recommendation,
            fxPlan,
            costBreakdown,
          }),
        );
      }
      const destinationDisclosure = buildDestinationAmountDisclosure({
        expectedDestinationMinor: recommendation.expectedDestinationAmount.minorUnits,
        destinationCurrency: record.intent.destinationCurrency,
        quoteExecutable: recommendation.quoteClassification === 'EXECUTABLE',
        contractualGuaranteeRef:
          recommendation.quoteClassification === 'EXECUTABLE' ? recommendation.recommendationId : null,
      });
      if (
        destinationDisclosure.expectedDestinationAmount.minorUnits <
        record.intent.minimumAcceptableDestinationMinor
      ) {
        return touch(
          Object.freeze({
            ...record,
            status: INTERNATIONAL_PAYMENT_STATUSES.REJECTED,
            routeRecommendation: recommendation,
            fxPlan,
            costBreakdown,
            destinationDisclosure,
          }),
        );
      }
      const binding = bindInternationalPaymentToEscAndAsc(recommendation);
      return touch(
        Object.freeze({
          ...record,
          status: INTERNATIONAL_PAYMENT_STATUSES.IN_PROGRESS,
          routeRecommendation: recommendation,
          fxPlan,
          costBreakdown,
          destinationDisclosure,
          escCapsuleCommitmentId: binding.escCapsuleCommitmentId,
          ascCertificateRef: binding.ascCertificateRef,
          executionLocked: true,
        }),
      );
    },

    attemptFailover(orchestrationId, unavailablePathId) {
      const record = store.get(orchestrationId);
      if (!record) throw new Error('not_found');
      if (!record.routeRecommendation) {
        return { record, outcome: 'no_prior_route' };
      }
      const corridor = findInternationalCorridor(registry, record.corridorId);
      if (!corridor) throw new Error('corridor_missing');
      const simKey = corridorSimulatorKey(record.corridorId) ?? 'USD-SAR';
      const graph = internationalSimulationGraph(simKey, input.clock.now());
      const context = {
        now: input.clock.now(),
        corridorId: record.corridorId,
        sourceJurisdiction: corridor.originJurisdiction,
        destinationJurisdiction: corridor.destinationJurisdiction,
        institutionEligible: true,
        customerEligible: true,
        customerAccountActive: true,
        providerAuthorized: true,
        sanctionsHit: false,
        complianceControlsOk: true,
        institutionLiquidityRequired: record.intent.sourceAmount,
        riskLimitMinor: corridor.maximumTransferMinor,
        permittedFundingMethods: corridor.eligibleFundingMethods,
        permittedProviders: null,
        assetFirewallOk: true,
        acceptedQuoteRequired: false,
        quoteAccepted: true,
        externalExecutionStateUnknown: record.status === INTERNATIONAL_PAYMENT_STATUSES.UNKNOWN_EXTERNAL,
      };
      const failover = handleRouteFailover(
        {
          graph,
          sourceAmount: record.intent.sourceAmount,
          destinationCurrency: record.intent.destinationCurrency,
          context,
          preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
          unavailablePathId,
          priorRecommendation: record.routeRecommendation,
          authorizationFingerprint: recommendationAuthorizationFingerprint(record.routeRecommendation),
        },
        createSimulationHeliosRoutePort(),
      );
      if (failover.outcome === 'DEFER') {
        return { record, outcome: failover.reason };
      }
      if (failover.outcome === 'BLOCKED' || !failover.recommendation) {
        return { record, outcome: failover.reason ?? 'blocked' };
      }
      if (failover.reauthorizationRequired) {
        return { record, outcome: 'reauthorization_required' };
      }
      const updated = touch(
        Object.freeze({
          ...record,
          routeRecommendation: failover.recommendation,
        }),
      );
      return { record: updated, outcome: failover.reason ?? 'failover_ok' };
    },

    recordExternalNotification(orchestrationId, fingerprint) {
      const record = store.get(orchestrationId);
      if (!record) throw new Error('not_found');
      if (record.externalNotificationFingerprints.includes(fingerprint)) {
        return record;
      }
      return touch(
        Object.freeze({
          ...record,
          externalNotificationFingerprints: Object.freeze([
            ...record.externalNotificationFingerprints,
            fingerprint,
          ]),
        }),
      );
    },

    attemptBeneficiaryUpdate(orchestrationId) {
      const record = store.get(orchestrationId);
      if (!record) throw new Error('not_found');
      if (record.beneficiaryLocked) {
        return Object.freeze({ permitted: false as const, reason: 'beneficiary_locked_after_authorization' });
      }
      return Object.freeze({ permitted: false as const, reason: 'not_authorized' });
    },

    markCompleted(orchestrationId) {
      const record = store.get(orchestrationId);
      if (!record) throw new Error('not_found');
      return touch(
        Object.freeze({
          ...record,
          status: INTERNATIONAL_PAYMENT_STATUSES.COMPLETED,
        }),
      );
    },
  });
}