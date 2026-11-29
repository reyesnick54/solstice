import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import { sealEnvelope, type DurableEventEnvelope } from '../../../events/src/envelope.ts';
import { DurableLocalEventBus } from '../../../events/src/durable-bus.ts';
import { InMemoryOutboxStore } from '../../../events/src/memory-outbox.ts';
import { InProcessTransport } from '../../../events/src/transport.ts';
import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import { CROSS_RAIL_ORCHESTRATION_SCHEMA, PRISM_CROSS_RAIL_SETTLEMENT_POSTURE } from './constants.ts';
import { buildOperationalExposureDashboard } from './dashboard.ts';
import { buildCrossRailDependencyGraph, mayExecuteIrreversibleLeg, advanceLegState } from './dependency-graph.ts';
import { evaluateAllFundingEligibility, evaluateFundingEligibility } from './eligibility.ts';
import type { FinancialActionRequiringFunding } from './taxonomy.ts';
import { openCrossRailException } from './exceptions.ts';
import { buildFundingFinalityEvidence, type BuildFundingEvidenceInput } from './funding-evidence.ts';
import { calculateCrossRailExposure, assertNoUncoveredIrreversibleDelivery } from './exposure.ts';
import { evaluateExposureLimits } from './limits.ts';
import { bindCapsuleWithFinalityEvidence } from './capsule.ts';
import { bindAscLegWithVerifiedFinality } from './asc-certificate.ts';
import { sealFundingEligibilityDecision, sealFundingFinalityEvidence } from './evidence-vault.ts';
import { CrossRailSuspensionRegistry } from './suspension.ts';
import type { CrossRailOrchestrationStore } from './store.ts';
import { InMemoryCrossRailOrchestrationStore } from './store.ts';
import type {
  CrossRailOrchestrationRecord,
  FundingEligibilityDecision,
  FundingFinalityEvidence,
  OperationalExposureDashboard,
} from './types.ts';
import type { LegTemplate } from './dependency-graph.ts';

export type PrismCrossRailSettlementService = {
  readonly store: CrossRailOrchestrationStore;
  readonly suspensions: CrossRailSuspensionRegistry;
  readonly posture: typeof PRISM_CROSS_RAIL_SETTLEMENT_POSTURE;
  beginOrchestration(input: {
    readonly idempotencyKey: string;
    readonly capsuleCommitmentId: string;
    readonly legTemplates: readonly LegTemplate[];
  }): Promise<CrossRailOrchestrationRecord>;
  attachFundingEvidence(
    orchestrationId: string,
    input: BuildFundingEvidenceInput,
  ): Promise<{ readonly record: CrossRailOrchestrationRecord; readonly evidence: FundingFinalityEvidence }>;
  evaluateAction(
    orchestrationId: string,
    fundingTransactionId: string,
    action: FinancialActionRequiringFunding,
  ): FundingEligibilityDecision;
  attemptIrreversibleLeg(orchestrationId: string, legId: string): Promise<{
    readonly permitted: boolean;
    readonly reason: string;
    readonly record: CrossRailOrchestrationRecord;
  }>;
  dashboard(): OperationalExposureDashboard;
  raiseException(
    orchestrationId: string,
    kind: import('./taxonomy.ts').CrossRailExceptionKind,
    exposureMinor: bigint,
  ): Promise<CrossRailOrchestrationRecord>;
};

export function createPrismCrossRailSettlementService(input: {
  readonly clock: Clock;
  readonly vault: EvidenceVault;
  readonly store?: CrossRailOrchestrationStore;
}): PrismCrossRailSettlementService {
  const store = input.store ?? new InMemoryCrossRailOrchestrationStore();
  const suspensions = new CrossRailSuspensionRegistry();
  const outbox = new InMemoryOutboxStore();
  const dispatcherClock = {
    now: () => input.clock.now(),
    nowMs: () => Date.parse(input.clock.now()),
  };
  const bus = new DurableLocalEventBus({
    outbox,
    transport: new InProcessTransport(),
    clock: dispatcherClock,
  });
  let aggregateSequence = 0;

  async function publishInboxSafe(
    eventType: string,
    payload: unknown,
    aggregateId: string,
  ): Promise<void> {
    aggregateSequence += 1;
    const envelope = sealEnvelope(
      {
        eventType,
        schemaVersion: 1,
        occurredAt: input.clock.now(),
        aggregateType: 'prism.cross_rail',
        aggregateId,
        producer: 'packages/payments/prism-cross-rail-settlement',
        payload,
      },
      aggregateSequence,
    );
    await bus.publish(envelope as DurableEventEnvelope);
  }

  function orchestrationIdFor(idempotencyKey: string): string {
    return commitCanonical({
      domain: CROSS_RAIL_ORCHESTRATION_SCHEMA,
      idempotencyKey,
    });
  }

  return Object.freeze({
    store,
    suspensions,
    posture: PRISM_CROSS_RAIL_SETTLEMENT_POSTURE,

    async beginOrchestration(beginInput) {
      const existing = store.getByIdempotencyKey(beginInput.idempotencyKey);
      if (existing) {
        return existing;
      }
      const orchestrationId = orchestrationIdFor(beginInput.idempotencyKey);
      const graph = buildCrossRailDependencyGraph({
        orchestrationId,
        capsuleCommitmentId: beginInput.capsuleCommitmentId,
        legTemplates: beginInput.legTemplates,
      });
      const record: CrossRailOrchestrationRecord = Object.freeze({
        orchestrationId,
        idempotencyKey: beginInput.idempotencyKey,
        graph,
        status: 'ACTIVE',
        fundingEvidence: Object.freeze([]),
        exceptions: Object.freeze([]),
      });
      store.put(record);
      await publishInboxSafe('prism.cross_rail.orchestration.begin', { orchestrationId, idempotencyKey: beginInput.idempotencyKey }, orchestrationId);
      return record;
    },

    async attachFundingEvidence(orchestrationId, evidenceInput) {
      const record = store.get(orchestrationId);
      if (!record) {
        throw new Error('orchestration_not_found');
      }
      const evidence = buildFundingFinalityEvidence(evidenceInput);
      sealFundingFinalityEvidence(input.vault, input.clock, evidence);
      const fundingEvidence = Object.freeze([...record.fundingEvidence, evidence]);
      const capsule = bindCapsuleWithFinalityEvidence({
        graph: record.graph,
        fundingEvidence,
        nowIso: input.clock.now(),
      });
      const next = store.put(
        Object.freeze({
          ...record,
          fundingEvidence,
          graph: Object.freeze({ ...record.graph, capsuleCommitmentId: capsule.capsuleCommitmentId }),
        }),
      );
      await publishInboxSafe(
        'prism.cross_rail.funding.evidence',
        { orchestrationId, evidenceId: evidence.evidenceId },
        orchestrationId,
      );
      return { record: next, evidence };
    },

    evaluateAction(orchestrationId, fundingTransactionId, action) {
      const record = store.get(orchestrationId);
      if (!record) {
        throw new Error('orchestration_not_found');
      }
      const evidence = record.fundingEvidence.find((row) => row.fundingTransactionId === fundingTransactionId);
      if (!evidence) {
        throw new Error('funding_evidence_not_found');
      }
      const decision = evaluateFundingEligibility(action, evidence);
      sealFundingEligibilityDecision(input.vault, input.clock, [decision], evidence.evidenceId);
      return decision;
    },

    async attemptIrreversibleLeg(orchestrationId, legId) {
      const record = store.get(orchestrationId);
      if (!record) {
        throw new Error('orchestration_not_found');
      }
      if (!mayExecuteIrreversibleLeg(record.graph, legId)) {
        const updated = store.put(Object.freeze({ ...record, status: 'EXCEPTION' }));
        return { permitted: false, reason: 'prerequisites_unsatisfied', record: updated };
      }
      const exposure = calculateCrossRailExposure({
        funding: record.fundingEvidence,
        legs: record.graph.legs,
      });
      const leg = record.graph.legs.find((row) => row.legId === legId);
      if (!leg) {
        throw new Error('leg_not_found');
      }
      const cover = assertNoUncoveredIrreversibleDelivery(exposure, leg.amountMinor);
      if (!cover.allowed) {
        return { permitted: false, reason: cover.reason, record };
      }
      const breaches = evaluateExposureLimits({ snapshot: exposure, funding: record.fundingEvidence });
      if (breaches.length > 0) {
        return { permitted: false, reason: 'exposure_limit_breach', record };
      }
      const funding = record.fundingEvidence[0] ?? null;
      bindAscLegWithVerifiedFinality({
        leg,
        fundingEvidence: funding,
        economicIntentCommitment: commitCanonical({ domain: 'sim.intent', orchestrationId }),
        authorizationEvidenceCommitment: commitCanonical({ domain: 'sim.auth', orchestrationId }),
        authorizedPrincipalCommitment: commitCanonical({ domain: 'sim.principal', orchestrationId }),
        policyCommitment: commitCanonical({ domain: 'sim.policy', orchestrationId }),
        reservationCommitment: commitCanonical({ domain: 'sim.reservation', orchestrationId }),
        executionEvidenceRoot: commitCanonical({ domain: 'sim.execution', legId }),
        reconciliationEvidenceCommitment: commitCanonical({ domain: 'sim.recon', legId }),
      });
      const graph = advanceLegState(record.graph, legId, 'FINALITY_OBSERVED');
      const next = store.put(
        Object.freeze({
          ...record,
          graph,
          status: 'ACTIVE',
        }),
      );
      await publishInboxSafe('prism.cross_rail.leg.irreversible', { orchestrationId, legId }, orchestrationId);
      return { permitted: true, reason: 'leg_advanced', record: next };
    },

    dashboard() {
      return buildOperationalExposureDashboard({ clock: input.clock, orchestrations: store.list() });
    },

    async raiseException(orchestrationId, kind, exposureMinor) {
      const record = store.get(orchestrationId);
      if (!record) {
        throw new Error('orchestration_not_found');
      }
      const currency = record.fundingEvidence[0]?.currency ?? asCurrencyCode('USD');
      const ex = openCrossRailException({
        exceptionId: commitCanonical({ domain: 'prism.exception', orchestrationId, kind }),
        kind,
        orchestrationId,
        openedAt: input.clock.now(),
        exposureMinor,
        currency,
        evidenceRefs: record.fundingEvidence.map((row) => row.evidenceId),
      });
      if (ex.suspended) {
        suspensions.suspend({
          suspensionId: ex.exceptionId,
          scope: 'SETTLEMENT_ROUTE',
          scopeKey: orchestrationId,
          reason: kind,
          clock: input.clock,
        });
      }
      const next = store.put(
        Object.freeze({
          ...record,
          status: 'EXCEPTION',
          exceptions: Object.freeze([...record.exceptions, ex]),
        }),
      );
      await publishInboxSafe('prism.cross_rail.exception', { exceptionId: ex.exceptionId, kind }, orchestrationId);
      return next;
    },
  });
}

export { evaluateAllFundingEligibility };