import { createHash, randomUUID } from 'node:crypto';

import type { Clock } from '../../../config/src/clock.ts';
import { addMs } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import { computeVerifiedEligibleAmount } from './calculation.ts';
import { evaluateSpendabilityGates, type GateEvaluationContext } from './gates.ts';
import { asSpendabilityDecisionId } from './ids.ts';
import type { CryptographicLedgerTwinRecord } from './ledger-twin.ts';
import { reason, type SpendabilityReason } from './reason-codes.ts';
import { newSpendabilityReservationId, SpendabilityReservationCoordinator } from './reservation.ts';
import { SpendabilityDecisionStore } from './store.ts';
import type {
  AgentSpendLimits,
  AppliedRestriction,
  InstitutionalAccountFinancialView,
  SpendabilityDecision,
  SpendabilityRequest,
} from './types.ts';
import { verifyInstitutionalFinancialState } from './verification.ts';

const DECISION_TTL_MS = 120_000;
const POLICY_VERSION = 'atlas-egse-policy-v1';

export type AssessSpendabilityInput = {
  readonly request: SpendabilityRequest;
  readonly view: InstitutionalAccountFinancialView;
  readonly twin: CryptographicLedgerTwinRecord;
  readonly agentLimits: AgentSpendLimits | null;
  readonly accountType: string;
  readonly settlementRail: string;
  readonly counterpartyEligible?: boolean;
  readonly jurisdictionPermitted?: boolean;
  readonly fraudSanctionsClear?: boolean;
  readonly riskOutcome?: GateEvaluationContext['riskOutcome'];
  readonly dailyPeriodRemainingMinor?: bigint | null;
  readonly transactionLimitMinor?: bigint | null;
  readonly aiConfidenceEligibleMinor?: bigint | null;
};

export class EvidenceGatedSpendabilityEngine {
  private readonly clock: Clock;
  private readonly evidence: EvidenceVault;
  readonly store: SpendabilityDecisionStore;
  readonly reservations: SpendabilityReservationCoordinator;

  constructor(
    clock: Clock,
    evidence: EvidenceVault,
    options: {
      readonly store?: SpendabilityDecisionStore;
      readonly reservations?: SpendabilityReservationCoordinator;
    } = {},
  ) {
    this.clock = clock;
    this.evidence = evidence;
    this.store = options.store ?? new SpendabilityDecisionStore();
    this.reservations = options.reservations ?? new SpendabilityReservationCoordinator();
  }

  assess(input: AssessSpendabilityInput): SpendabilityDecision {
    const now = this.clock.now();
    const verification = verifyInstitutionalFinancialState({
      view: input.view,
      twin: input.twin,
      now,
      freshnessKey: {
        institutionId: input.request.institutionId,
        accountType: input.accountType,
        economicActionType: input.request.economicActionType,
        settlementRail: input.settlementRail,
      },
      accountType: input.accountType,
      settlementRail: input.settlementRail,
    });

    const gateCtx: GateEvaluationContext = {
      request: input.request,
      view: input.view,
      twin: input.twin,
      agentLimits: input.agentLimits,
      now,
      priorTwinHash: this.store.getLatestTwinHash(),
      expectedSequence: this.store.getLatestTwinHash() ? 2n : 1n,
      counterpartyEligible: input.counterpartyEligible ?? true,
      jurisdictionPermitted: input.jurisdictionPermitted ?? true,
      fraudSanctionsClear: input.fraudSanctionsClear ?? true,
      riskOutcome: input.riskOutcome ?? null,
      dailyPeriodRemainingMinor: input.dailyPeriodRemainingMinor ?? null,
      transactionLimitMinor: input.transactionLimitMinor ?? null,
      aiConfidenceEligibleMinor: input.aiConfidenceEligibleMinor ?? null,
    };

    const gates = evaluateSpendabilityGates(gateCtx);
    const allHardFailures: SpendabilityReason[] = [
      ...(verification.ok ? [] : verification.reasons),
      ...gates.hardFailures,
    ];

    if (allHardFailures.length > 0) {
      return this.finalizeDecision({
        request: input.request,
        requestedAmountMinor: input.request.requestedAmountMinor,
        verifiedEligibleAmountMinor: 0n,
        status: 'REJECTED',
        evidenceRefs: [input.view.evidenceRef, input.twin.evidenceRef],
        appliedRestrictions: [],
        riskDecisionRef: null,
        reservationRequired: false,
        reasons: allHardFailures,
        now,
        twin: input.twin,
      });
    }

    const pending = this.reservations.pendingReservationTotal(input.request.accountRef, input.request.currency);
    const capLimits = gates.limits.map((l) => l.capMinor);
    const funding = computeVerifiedEligibleAmount({
      view: input.view,
      pendingReservationMinor: pending,
      verifiedSpendingCaps: capLimits,
      requestedAmountMinor: input.request.requestedAmountMinor,
    });

    let verifiedEligible = funding.verifiedEligibleMinor;
    const softReasons: SpendabilityReason[] = [];

    const aiConfidenceEligibleMinor = input.aiConfidenceEligibleMinor;
    if (aiConfidenceEligibleMinor != null && aiConfidenceEligibleMinor > verifiedEligible) {
      softReasons.push(
        reason(
          'AI_CONFIDENCE_CANNOT_OVERRIDE',
          'AI confidence ceiling cannot widen hard financial eligibility',
          'ADMIN',
        ),
      );
    }

    const appliedRestrictions: AppliedRestriction[] = gates.limits.map((l) =>
      Object.freeze({
        kind: l.kind,
        limitMinor: l.capMinor,
        sourceRef: l.sourceRef,
      }),
    );

    if (verifiedEligible < input.request.requestedAmountMinor) {
      softReasons.push(
        reason(
          'APPROVED_WITH_REDUCED_ELIGIBLE_AMOUNT',
          'Eligible amount reduced by conservative limit intersection',
          'USER',
        ),
      );
    }

    if (verifiedEligible <= 0n) {
      return this.finalizeDecision({
        request: input.request,
        requestedAmountMinor: input.request.requestedAmountMinor,
        verifiedEligibleAmountMinor: 0n,
        status: 'REJECTED',
        evidenceRefs: [input.view.evidenceRef, input.twin.evidenceRef],
        appliedRestrictions,
        riskDecisionRef: null,
        reservationRequired: false,
        reasons: [
          ...softReasons,
          reason('INSUFFICIENT_AVAILABLE_BALANCE', 'No verified eligible funds for this request', 'USER'),
        ],
        now,
        twin: input.twin,
      });
    }

    const status = verifiedEligible < input.request.requestedAmountMinor ? 'PARTIALLY_APPROVED' : 'APPROVED';
    const reservationRequired = verifiedEligible > 0n;

    return this.finalizeDecision({
      request: input.request,
      requestedAmountMinor: input.request.requestedAmountMinor,
      verifiedEligibleAmountMinor: verifiedEligible,
      status,
      evidenceRefs: [input.view.evidenceRef, input.twin.evidenceRef],
      appliedRestrictions,
      riskDecisionRef: input.riskOutcome ? `risk:${input.riskOutcome}` : null,
      reservationRequired,
      reasons: softReasons,
      now,
      twin: input.twin,
    });
  }

  private finalizeDecision(input: {
    readonly request: SpendabilityRequest;
    readonly requestedAmountMinor: bigint;
    readonly verifiedEligibleAmountMinor: bigint;
    readonly status: SpendabilityDecision['status'];
    readonly evidenceRefs: readonly string[];
    readonly appliedRestrictions: readonly AppliedRestriction[];
    readonly riskDecisionRef: string | null;
    readonly reservationRequired: boolean;
    readonly reasons: readonly SpendabilityReason[];
    readonly now: import('../../../domain/src/time.ts').UtcInstant;
    readonly twin: CryptographicLedgerTwinRecord;
  }): SpendabilityDecision {
    const decisionId = asSpendabilityDecisionId(`spd_${randomUUID()}`);
    const decisionExpiresAt = addMs(input.now, DECISION_TTL_MS);
    const reasonCodes = [...new Set(input.reasons.map((r) => r.code))];

    const material = JSON.stringify({
      decisionId,
      requestId: input.request.requestId,
      requested: input.requestedAmountMinor.toString(),
      eligible: input.verifiedEligibleAmountMinor.toString(),
      status: input.status,
      policyVersion: POLICY_VERSION,
      evidenceRefs: input.evidenceRefs,
      twinHash: input.twin.twinHash,
    });
    const decisionHash = createHash('sha256').update(material).digest('hex');

    const decision: SpendabilityDecision = Object.freeze({
      decisionId,
      requestId: input.request.requestId,
      institutionId: input.request.institutionId,
      accountRef: input.request.accountRef,
      currency: input.request.currency,
      requestedAmountMinor: input.requestedAmountMinor,
      verifiedEligibleAmountMinor: input.verifiedEligibleAmountMinor,
      status: input.status,
      evidenceRefs: Object.freeze([...input.evidenceRefs]),
      appliedRestrictions: Object.freeze([...input.appliedRestrictions]),
      policyVersion: POLICY_VERSION,
      riskDecisionRef: input.riskDecisionRef,
      reservationRequirements: Object.freeze({
        required: input.reservationRequired,
        reservationId: input.reservationRequired ? newSpendabilityReservationId(decisionId) : null,
        holdAmountMinor: input.reservationRequired ? input.verifiedEligibleAmountMinor : null,
      }),
      decisionExpiresAt,
      reasonCodes: Object.freeze(reasonCodes),
      reasons: Object.freeze([...input.reasons]),
      decisionHash,
      decidedAt: input.now,
    });

    this.store.record(decision);
    this.store.setLatestTwinHash(input.twin.twinHash);
    this.evidence.seal('ATLAS_SPENDABILITY_DECISION', {
      decisionId: decision.decisionId,
      decisionHash,
      status: decision.status,
      verifiedEligibleAmountMinor: decision.verifiedEligibleAmountMinor.toString(),
      requestId: decision.requestId,
    });

    return decision;
  }
}