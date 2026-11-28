import type { Clock } from '../../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import type { ExecutionAuthority } from '../../../../permissions/src/execution-authority.ts';
import { InMemoryOutboxStore, outboxRecordFromEnvelope } from '../../../../events/src/memory-outbox.ts';
import { sealEnvelope, type DurableEventEnvelope } from '../../../../events/src/envelope.ts';
import type { ComplianceKernel } from '../../../../kernel/src/kernel.ts';
import type { KernelFacts } from '../../../../kernel/src/proofs.ts';
import { SpendabilityReservationCoordinator } from '../reservation.ts';
import { reevaluateBeforeExecution } from '../reevaluation.ts';
import type { SpendabilityDecision, SpendabilityRequest } from '../types.ts';
import { validateSettlementDependencyGraph, legPrerequisitesSatisfied } from './dependency-graph.ts';
import { sealSettlementTransition } from './evidence.ts';
import { finalityAtLeast, finalityIsReversible, submissionImpliedFinality } from './finality.ts';
import type { SettlementLegExecutionPort } from './leg-ports.ts';
import { allPredicatesSatisfied, evaluateSettlementPredicates, type PredicateEvaluationContext } from './predicates.ts';
import { recoveryGuidanceForInstruction, type RecoveryGuidance } from './recovery.ts';
import { InMemorySettlementCoordinationStore } from './store.ts';
import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { SettlementInstruction, SettlementCoordinationSnapshot, SettlementLeg, AuthenticatedEvidenceRef } from './types.ts';
import type { AtlasSettlementId, AtlasSettlementLegId } from './ids.ts';
import type { SettlementInstructionLifecycle, SettlementFinalityStage } from './taxonomy.ts';

export type AtlasMdcsCoordinatorOptions = {
  readonly clock: Clock;
  readonly evidence: EvidenceVault;
  readonly reservations?: SpendabilityReservationCoordinator;
  readonly store?: InMemorySettlementCoordinationStore;
  readonly legPorts: readonly SettlementLegExecutionPort[];
  readonly kernel?: ComplianceKernel;
  readonly outbox?: InMemoryOutboxStore;
};

function mapLegs(
  instruction: SettlementInstruction,
  mapFn: (leg: SettlementLeg) => SettlementLeg,
): SettlementInstruction {
  return Object.freeze({
    ...instruction,
    legs: Object.freeze(instruction.legs.map(mapFn)),
    updatedAt: instruction.updatedAt,
  });
}

function transition(
  instruction: SettlementInstruction,
  lifecycleState: SettlementInstructionLifecycle,
  at: UtcInstant,
): SettlementInstruction {
  return Object.freeze({ ...instruction, lifecycleState, updatedAt: at });
}

function portForKind(ports: readonly SettlementLegExecutionPort[], kind: SettlementLeg['kind']): SettlementLegExecutionPort | null {
  return ports.find((p) => p.legKind === kind) ?? null;
}

export class AtlasMultiDomainConditionalSettlementEngine {
  private readonly clock: Clock;
  private readonly evidence: EvidenceVault;
  private readonly reservations: SpendabilityReservationCoordinator;
  readonly store: InMemorySettlementCoordinationStore;
  private readonly legPorts: readonly SettlementLegExecutionPort[];
  private readonly kernel: ComplianceKernel | null;
  private readonly outbox: InMemoryOutboxStore;
  private readonly processedEventKeys = new Set<string>();

  constructor(options: AtlasMdcsCoordinatorOptions) {
    this.clock = options.clock;
    this.evidence = options.evidence;
    this.reservations = options.reservations ?? new SpendabilityReservationCoordinator();
    this.store = options.store ?? new InMemorySettlementCoordinationStore();
    this.legPorts = options.legPorts;
    this.kernel = options.kernel ?? null;
    this.outbox = options.outbox ?? new InMemoryOutboxStore();
  }

  register(instruction: SettlementInstruction): SettlementCoordinationSnapshot {
    const existing = this.store.getByIdempotency(instruction.idempotencyKey);
    if (existing) {
      return existing;
    }
    const sealed = sealSettlementTransition(this.evidence, this.clock, {
      instruction,
      transition: 'REGISTERED',
      detail: { legCount: instruction.legs.length },
    });
    const snapshot: SettlementCoordinationSnapshot = Object.freeze({
      instruction,
      sealedEvidenceRefs: Object.freeze([sealed]),
      workflowGeneration: 0,
    });
    this.store.put(snapshot);
    void this.enqueueEvent('SettlementInstructionRegistered', instruction);
    return snapshot;
  }

  validate(settlementId: AtlasSettlementId): SettlementCoordinationSnapshot | { readonly error: string } {
    const snap = this.store.get(settlementId);
    if (!snap) {
      return { error: 'unknown settlement' };
    }
    const graph = validateSettlementDependencyGraph(snap.instruction.legs, snap.instruction.dependencyEdges);
    if (!graph.valid) {
      const failed = this.store.updateInstruction(settlementId, (prior) =>
        transition(prior, 'EXCEPTION', this.clock.now()),
      );
      return failed ?? { error: graph.reason };
    }
    const disabledLeg = snap.instruction.legs.find((l) => !l.enabled);
    if (disabledLeg && disabledLeg.kind === 'PRISM_STABLECOIN_SETTLEMENT') {
      // Future rail — leg remains gated until activation policy permits.
    }
    const updated = this.store.updateInstruction(settlementId, (prior) => {
      const legs = prior.legs.map((leg) =>
        Object.freeze({ ...leg, lifecycleState: 'VALIDATED' as const }),
      );
      return transition(Object.freeze({ ...prior, legs: Object.freeze(legs) }), 'VALIDATED', this.clock.now());
    });
    if (!updated) {
      return { error: 'update failed' };
    }
    sealSettlementTransition(this.evidence, this.clock, {
      instruction: updated.instruction,
      transition: 'VALIDATED',
      detail: { executionOrder: graph.executionOrder },
    });
    return updated;
  }

  authorize(
    settlementId: AtlasSettlementId,
    authority: ExecutionAuthority | null,
    authorizationEvidenceRefs: readonly string[],
  ): SettlementCoordinationSnapshot | { readonly error: string } {
    const snap = this.store.get(settlementId);
    if (!snap || snap.instruction.lifecycleState !== 'VALIDATED') {
      return { error: 'settlement not validated' };
    }
    if (authorizationEvidenceRefs.length === 0) {
      return { error: 'authorization evidence required' };
    }
    const updated = this.store.updateInstruction(settlementId, (prior) =>
      Object.freeze({
        ...transition(prior, 'AUTHORIZED', this.clock.now()),
        authorizationEvidenceRefs: Object.freeze([...authorizationEvidenceRefs]),
        executionAuthority: authority,
      }),
    );
    return updated ?? { error: 'authorize failed' };
  }

  async reserveFunds(
    settlementId: AtlasSettlementId,
    input: {
      readonly reservationId: import('../ids.ts').SpendabilityReservationId;
      readonly accountRef: string;
      readonly currency: string;
      readonly amountMinor: bigint;
      readonly verifiedAvailableMinor: bigint;
      readonly authority: ExecutionAuthority;
      readonly expiresAt: UtcInstant;
    },
  ): Promise<SettlementCoordinationSnapshot | { readonly error: string }> {
    const snap = this.store.get(settlementId);
    if (!snap || snap.instruction.lifecycleState !== 'AUTHORIZED') {
      return { error: 'not authorized' };
    }
    this.store.updateInstruction(settlementId, (prior) => transition(prior, 'RESERVATION_PENDING', this.clock.now()));
    const outcome = await this.reservations.tryAcquireAtomic({
      ...input,
      now: this.clock.now(),
      expiresAt: input.expiresAt,
    });
    if (outcome.outcome !== 'ACQUIRED') {
      this.store.updateInstruction(settlementId, (prior) => transition(prior, 'EXCEPTION', this.clock.now()));
      return { error: outcome.message };
    }
    const updated = this.store.updateInstruction(settlementId, (prior) =>
      Object.freeze({
        ...transition(prior, 'RESERVED', this.clock.now()),
        reservationRefs: Object.freeze([...prior.reservationRefs, input.reservationId]),
      }),
    );
    return updated ?? { error: 'reserve update failed' };
  }

  evaluatePredicates(
    settlementId: AtlasSettlementId,
    ctx: PredicateEvaluationContext,
  ): SettlementCoordinationSnapshot | { readonly error: string } {
    const snap = this.store.get(settlementId);
    if (!snap || (snap.instruction.lifecycleState !== 'RESERVED' && snap.instruction.lifecycleState !== 'AUTHORIZED')) {
      return { error: 'reservation not complete' };
    }
  const instructionPredicates = evaluateSettlementPredicates(
      ['VERIFIED_FUNDS_RESERVATION', 'POLICY_ELIGIBILITY'],
      null,
      ctx,
    );
    const legPredicates = snap.instruction.legs.flatMap((leg) =>
      evaluateSettlementPredicates(leg.requiredPredicates, leg.legId, ctx),
    );
    const predicates = Object.freeze([...instructionPredicates, ...legPredicates]);
    if (!allPredicatesSatisfied(predicates)) {
      this.store.updateInstruction(settlementId, (prior) => transition(prior, 'EXCEPTION', this.clock.now()));
      return { error: 'predicate evidence insufficient' };
    }
    const updated = this.store.updateInstruction(settlementId, (prior) =>
      Object.freeze({
        ...transition(prior, 'READY_FOR_EXECUTION', this.clock.now()),
        predicates,
      }),
    );
    return updated ?? { error: 'predicate update failed' };
  }

  reevaluateBeforeIrreversible(
    settlementId: AtlasSettlementId,
    input: {
      readonly priorDecision: SpendabilityDecision;
      readonly request: SpendabilityRequest;
      readonly view: import('../types.ts').InstitutionalAccountFinancialView;
      readonly agentLimits: import('../types.ts').AgentSpendLimits | null;
      readonly accountType: string;
      readonly counterpartyRef: string;
      readonly quoteExpiresAt: UtcInstant | null;
      readonly policyVersion: string;
      readonly reservationStillValid: boolean;
      readonly kernelFacts?: KernelFacts;
    },
  ): { readonly proceed: true } | { readonly proceed: false; readonly reason: string } {
    const snap = this.store.get(settlementId);
    if (!snap) {
      return { proceed: false, reason: 'unknown settlement' };
    }
    const result = reevaluateBeforeExecution({
      priorDecision: input.priorDecision,
      request: input.request,
      view: input.view,
      agentLimits: input.agentLimits,
      now: this.clock.now(),
      freshnessKey: {
        institutionId: input.request.institutionId,
        accountType: input.accountType,
        economicActionType: input.request.economicActionType,
        settlementRail: 'ATLAS_MDCS',
      },
      accountType: input.accountType,
      counterpartyRef: input.counterpartyRef,
      quoteExpiresAt: input.quoteExpiresAt,
      policyVersion: input.policyVersion,
      reservationStillValid: input.reservationStillValid,
    });
    if (result.outcome === 'REJECT') {
      this.store.updateInstruction(settlementId, (prior) => transition(prior, 'CANCELLED', this.clock.now()));
      return { proceed: false, reason: result.reasons.map((r) => r.code).join(',') };
    }
    void this.kernel;
    void input.kernelFacts;
    return { proceed: true };
  }

  async executeSettlementWorkflow(
    settlementId: AtlasSettlementId,
    legSimulationModes: Readonly<Record<string, 'SUCCESS' | 'UNAVAILABLE' | 'TIMEOUT_UNKNOWN' | 'ACCEPTED_ONLY'>> = {},
  ): Promise<SettlementCoordinationSnapshot | { readonly error: string }> {
    const snap = this.store.get(settlementId);
    if (!snap) {
      return { error: 'unknown settlement' };
    }
    if (snap.instruction.lifecycleState !== 'READY_FOR_EXECUTION' && snap.instruction.lifecycleState !== 'PARTIALLY_SETTLED') {
      return { error: 'not ready for execution' };
    }
    if (Date.parse(this.clock.now()) > Date.parse(snap.instruction.executionDeadline)) {
      this.store.updateInstruction(settlementId, (prior) => transition(prior, 'EXPIRED', this.clock.now()));
      return { error: 'execution deadline expired' };
    }

    const graph = validateSettlementDependencyGraph(snap.instruction.legs, snap.instruction.dependencyEdges);
    if (!graph.valid) {
      return { error: graph.reason };
    }

    let current = snap.instruction;
    this.store.updateInstruction(settlementId, (prior) => transition(prior, 'SUBMITTED', this.clock.now()));

    const finalized = new Set<AtlasSettlementLegId>();
    let anyPending = false;
    let anyFailed = false;
    let anyPartial = false;

    for (const legId of graph.executionOrder) {
      const leg = current.legs.find((l) => l.legId === legId);
      if (!leg || !leg.enabled) {
        continue;
      }
      if (!legPrerequisitesSatisfied(leg, finalized)) {
        return { error: 'dependency bypass attempted' };
      }
      if (leg.submissionRef && leg.finality && !finalityIsReversible(leg.finality.stage)) {
        finalized.add(leg.legId);
        continue;
      }

      const port = portForKind(this.legPorts, leg.kind);
      if (!port) {
        anyFailed = true;
        continue;
      }

      const mode = legSimulationModes[leg.legId] ?? legSimulationModes[leg.kind] ?? 'SUCCESS';
      const outcome = await port.submit({
        legId: leg.legId,
        idempotencyKey: leg.idempotencyKey,
        sourceAmount: leg.sourceAmount,
        destinationAmount: leg.destinationAmount,
        institutionId: leg.institutionId,
        accountRef: leg.accountRef,
        counterpartyRef: leg.counterpartyRef,
        simulationMode: mode,
      });

      const implied = submissionImpliedFinality(outcome);
      const nextLeg = (patch: Partial<SettlementLeg>): SettlementLeg =>
        Object.freeze({
          ...leg,
          ...patch,
          submissionAttemptCount: leg.submissionAttemptCount + (outcome.kind === 'SUBMISSION_UNKNOWN' ? 1 : 1),
          lastSubmissionAt: this.clock.now(),
        });

      if (outcome.kind === 'LEG_UNAVAILABLE') {
        anyFailed = true;
        current = mapLegs(current, (l) =>
          l.legId === leg.legId ? nextLeg({ lifecycleState: 'EXCEPTION', finality: null }) : l,
        );
        continue;
      }

      if (outcome.kind === 'SUBMISSION_UNKNOWN') {
        anyPending = true;
        current = mapLegs(current, (l) =>
          l.legId === leg.legId
            ? nextLeg({
                lifecycleState: 'PENDING_FINALITY',
                submissionRef: outcome.submissionRef,
                finality: Object.freeze({
                  stage: 'REQUEST_ACCEPTED',
                  observedAt: this.clock.now(),
                  providerRef: outcome.submissionRef,
                  reversible: true,
                }),
              })
            : l,
        );
        continue;
      }

      if (outcome.kind === 'REJECTED') {
        anyFailed = true;
        current = mapLegs(current, (l) =>
          l.legId === leg.legId ? nextLeg({ lifecycleState: 'EXCEPTION', finality: null }) : l,
        );
        continue;
      }

      const stage = implied ?? 'REQUEST_ACCEPTED';
      const legRecord = nextLeg({
        lifecycleState: finalityAtLeast(stage, leg.requiredFinality) ? 'FINALIZED' : 'PENDING_FINALITY',
        submissionRef: outcome.submissionRef,
        finality: Object.freeze({
          stage,
          observedAt: this.clock.now(),
          providerRef: outcome.submissionRef,
          reversible: finalityIsReversible(stage),
        }),
      });
      current = mapLegs(current, (l) => (l.legId === leg.legId ? legRecord : l));

      if (finalityAtLeast(stage, leg.requiredFinality)) {
        finalized.add(leg.legId);
      } else {
        anyPending = true;
        anyPartial = true;
      }
    }

    const enabledCount = current.legs.filter((l) => l.enabled).length;
    const allFinalized = finalized.size === enabledCount && enabledCount > 0;

    let lifecycle: SettlementInstructionLifecycle = 'PENDING_FINALITY';
    if (anyFailed && finalized.size > 0) {
      lifecycle = 'PARTIALLY_SETTLED';
    } else if (anyFailed) {
      lifecycle = 'EXCEPTION';
    } else if (allFinalized) {
      lifecycle = 'FINALIZED';
    } else if (anyPending || anyPartial) {
      lifecycle = 'PENDING_FINALITY';
    }

    if (lifecycle === 'FINALIZED') {
      void this.enqueueEvent('SettlementFinalized', current);
    }

    const updated = this.store.updateInstruction(settlementId, () =>
      Object.freeze({
        ...current,
        lifecycleState: lifecycle,
        updatedAt: this.clock.now(),
      }),
    );
    if (!updated) {
      return { error: 'execution persist failed' };
    }
    sealSettlementTransition(this.evidence, this.clock, {
      instruction: updated.instruction,
      transition: 'EXECUTED',
      detail: { lifecycle },
    });
    return updated;
  }

  reconcile(settlementId: AtlasSettlementId): SettlementCoordinationSnapshot | { readonly error: string } {
    const snap = this.store.get(settlementId);
    if (!snap || (snap.instruction.lifecycleState !== 'FINALIZED' && snap.instruction.lifecycleState !== 'PARTIALLY_SETTLED')) {
      return { error: 'not reconcilable' };
    }
    const updated = this.store.updateInstruction(settlementId, (prior) =>
      transition(prior, 'RECONCILED', this.clock.now()),
    );
    return updated ?? { error: 'reconcile failed' };
  }

  resumeAfterInterruption(settlementId: AtlasSettlementId): RecoveryGuidance {
    const snap = this.store.get(settlementId);
    if (!snap) {
      return Object.freeze({ action: 'NOOP', reason: 'missing' });
    }
    return recoveryGuidanceForInstruction(snap.instruction);
  }

  promoteLegFinality(
    settlementId: AtlasSettlementId,
    legId: AtlasSettlementLegId,
    stage: SettlementFinalityStage,
    evidenceRef: AuthenticatedEvidenceRef,
  ): SettlementCoordinationSnapshot | { readonly error: string } {
    const snap = this.store.get(settlementId);
    if (!snap) {
      return { error: 'unknown settlement' };
    }
    const updated = this.store.updateInstruction(settlementId, (prior) => {
      const legs = prior.legs.map((leg) => {
        if (leg.legId !== legId) {
          return leg;
        }
        return Object.freeze({
          ...leg,
          finality: Object.freeze({
            stage,
            observedAt: this.clock.now(),
            providerRef: evidenceRef.evidenceRef,
            reversible: finalityIsReversible(stage),
          }),
          lifecycleState: finalityAtLeast(stage, leg.requiredFinality) ? ('FINALIZED' as const) : leg.lifecycleState,
        });
      });
      return Object.freeze({ ...prior, legs: Object.freeze(legs), updatedAt: this.clock.now() });
    });
    return updated ?? { error: 'promote failed' };
  }

  private async enqueueEvent(eventType: string, instruction: SettlementInstruction): Promise<void> {
    const dedupe = `${eventType}:${instruction.idempotencyKey}`;
    if (this.processedEventKeys.has(dedupe)) {
      return;
    }
    this.processedEventKeys.add(dedupe);
    const envelope: DurableEventEnvelope = sealEnvelope(
      {
        eventType,
        schemaVersion: 1,
        aggregateId: instruction.settlementId,
        aggregateType: 'AtlasSettlementInstruction',
        payload: Object.freeze({
          settlementId: instruction.settlementId,
          correlationId: instruction.correlationId,
          lifecycleState: instruction.lifecycleState,
          idempotencyKey: instruction.idempotencyKey,
        }),
        occurredAt: this.clock.now(),
        correlationId: instruction.correlationId,
        producer: 'packages/treasury/atlas-mdcs',
      },
      this.processedEventKeys.size,
    );
    await this.outbox.enqueue(outboxRecordFromEnvelope(envelope, this.clock.now()));
  }
}
