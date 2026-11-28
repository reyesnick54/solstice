import type { UtcInstant } from '../../../domain/src/time.ts';
import { verifySourceSequenceIntegrity } from './ledger-twin.ts';
import type { CryptographicLedgerTwinRecord } from './ledger-twin.ts';
import { reason, type SpendabilityReason, type SpendabilityReasonCode } from './reason-codes.ts';
import type { AgentSpendLimits, InstitutionalAccountFinancialView, SpendabilityRequest } from './types.ts';

export type GateEvaluationContext = {
  readonly request: SpendabilityRequest;
  readonly view: InstitutionalAccountFinancialView;
  readonly twin: CryptographicLedgerTwinRecord;
  readonly agentLimits: AgentSpendLimits | null;
  readonly now: UtcInstant;
  readonly priorTwinHash: string | null;
  readonly expectedSequence: bigint;
  readonly counterpartyEligible: boolean;
  readonly jurisdictionPermitted: boolean;
  readonly fraudSanctionsClear: boolean;
  readonly riskOutcome: 'ALLOW_SIMULATION' | 'REQUIRE_REVIEW' | 'BLOCK' | 'INSUFFICIENT_DATA' | null;
  readonly dailyPeriodRemainingMinor: bigint | null;
  readonly transactionLimitMinor: bigint | null;
  readonly aiConfidenceEligibleMinor: bigint | null;
};

export type GateEvaluationResult = {
  readonly hardFailures: readonly SpendabilityReason[];
  readonly reasonCodes: readonly SpendabilityReasonCode[];
  readonly limits: readonly { readonly kind: string; readonly capMinor: bigint; readonly sourceRef: string }[];
};

function push(limit: GateEvaluationResult['limits'][number], limits: GateEvaluationResult['limits']): void {
  (limits as { kind: string; capMinor: bigint; sourceRef: string }[]).push(limit);
}

export function evaluateSpendabilityGates(ctx: GateEvaluationContext): GateEvaluationResult {
  const hardFailures: SpendabilityReason[] = [];
  const limits: GateEvaluationResult['limits'][number][] = [];

  if (Date.parse(ctx.now) >= Date.parse(ctx.request.requestExpiresAt)) {
    hardFailures.push(reason('REQUEST_EXPIRED', 'Spendability request has expired'));
  }

  if (!ctx.view.institutionAvailable) {
    hardFailures.push(reason('INSTITUTION_UNAVAILABLE', 'Institution is not available for spendability'));
  }

  if (ctx.view.ownershipPrincipalId !== ctx.request.authorizedPrincipalId) {
    hardFailures.push(reason('ACCOUNT_OWNERSHIP_FAILED', 'Authorized principal does not own the account'));
  }

  if (ctx.view.accountStatus !== 'ACTIVE') {
    hardFailures.push(reason('ACCOUNT_STATUS_BLOCKED', `Account status is ${ctx.view.accountStatus}`));
  }

  if (ctx.view.currency !== ctx.request.currency) {
    hardFailures.push(reason('CURRENCY_INCOMPATIBLE', 'Requested currency does not match account currency'));
  }

  if (
    !verifySourceSequenceIntegrity(
      ctx.twin.priorTwinHash,
      ctx.priorTwinHash,
      ctx.twin.sequenceNumber,
      ctx.expectedSequence,
    )
  ) {
    hardFailures.push(reason('SOURCE_SEQUENCE_BROKEN', 'Ledger twin sequence integrity check failed'));
  }

  if (!ctx.counterpartyEligible) {
    hardFailures.push(reason('COUNTERPARTY_INELIGIBLE', 'Counterparty is not eligible for this action'));
  }

  if (!ctx.jurisdictionPermitted) {
    hardFailures.push(reason('JURISDICTION_DENIED', 'Jurisdiction does not permit this economic action'));
  }

  if (!ctx.fraudSanctionsClear) {
    hardFailures.push(reason('FRAUD_OR_SANCTIONS_BLOCK', 'Fraud or sanctions controls blocked the request'));
  }

  if (ctx.riskOutcome === 'BLOCK' || ctx.riskOutcome === 'INSUFFICIENT_DATA') {
    hardFailures.push(reason('RISK_ENGINE_BLOCK', `Risk engine returned ${ctx.riskOutcome ?? 'BLOCK'}`));
  }

  if (ctx.agentLimits?.mandateRevoked) {
    hardFailures.push(reason('AGENT_MANDATE_REVOKED', 'Agent mandate has been revoked'));
  }

  if (ctx.transactionLimitMinor !== null) {
    push({ kind: 'TRANSACTION_LIMIT', capMinor: ctx.transactionLimitMinor, sourceRef: 'product-policy' }, limits);
  }

  if (ctx.dailyPeriodRemainingMinor !== null) {
    push(
      { kind: 'DAILY_PERIOD_LIMIT', capMinor: ctx.dailyPeriodRemainingMinor, sourceRef: 'product-policy' },
      limits,
    );
  }

  if (ctx.agentLimits && !ctx.agentLimits.mandateRevoked) {
    push(
      {
        kind: 'AGENT_TRANSACTION_LIMIT',
        capMinor: ctx.agentLimits.transactionLimitMinor,
        sourceRef: ctx.agentLimits.policyRef,
      },
      limits,
    );
    push(
      {
        kind: 'AGENT_DAILY_REMAINING',
        capMinor: ctx.agentLimits.dailyRemainingMinor,
        sourceRef: ctx.agentLimits.policyRef,
      },
      limits,
    );
  }

  const reasonCodes = [
    ...hardFailures.map((r) => r.code),
    ...limits.map(() => 'APPROVED_WITH_REDUCED_ELIGIBLE_AMOUNT' as const),
  ].filter((code, index, all) => all.indexOf(code) === index);

  return Object.freeze({
    hardFailures: Object.freeze(hardFailures),
    reasonCodes: Object.freeze(reasonCodes),
    limits: Object.freeze(limits),
  });
}