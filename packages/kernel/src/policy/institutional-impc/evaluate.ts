import type { UtcInstant } from '../../../../domain/src/time.ts';
import { DECISION_RANK, type DecisionStatus } from '../../../../permissions/src/decision.ts';
import { evaluatePredicate, type FactMap } from '../predicates.ts';
import { exceedsAggregateLimit, type ReferenceRateLookup } from './fx-limits.ts';
import type { ImpcReasonCode } from './taxonomy.ts';
import type {
  CompiledInstitutionalPolicy,
  InstitutionalPolicyEvaluationResult,
  InstitutionalTransactionFacts,
  PolicyVersionCommitment,
} from './types.ts';
import { buildPolicyCommitment } from './commitment.ts';

export function institutionalFactsToMap(facts: InstitutionalTransactionFacts): FactMap {
  return Object.freeze({
    actionType: facts.actionType,
    'amount.currency': facts.currency,
    'amount.minorUnits': facts.minorUnits.toString(),
    'beneficiary.status': facts.beneficiaryKnown ? 'APPROVED_INSTITUTIONAL' : 'UNKNOWN',
    'customer.jurisdiction': facts.jurisdiction,
    'product.accountClass': facts.accountClass,
    'product.id': facts.productId,
  });
}

function escalate(current: DecisionStatus, next: DecisionStatus): DecisionStatus {
  return DECISION_RANK[next] > DECISION_RANK[current] ? next : current;
}

export function evaluateInstitutionalPolicy(input: {
  readonly compiled: CompiledInstitutionalPolicy;
  readonly facts: InstitutionalTransactionFacts;
  readonly at: UtcInstant;
  readonly rates?: ReferenceRateLookup;
  readonly simulation?: boolean;
}): InstitutionalPolicyEvaluationResult {
  const reasonCodes: ImpcReasonCode[] = [];
  let decision: DecisionStatus = 'ALLOW';
  const factMap = institutionalFactsToMap(input.facts);
  const { manifest } = input.compiled;

  if (!manifest.authorizedFinancialActions.includes(input.facts.actionType)) {
    reasonCodes.push('IMPC_UNSUPPORTED_ACTION');
    decision = escalate(decision, 'BLOCK');
  }

  if (!manifest.permittedCurrencies.includes(input.facts.currency)) {
    reasonCodes.push('IMPC_CURRENCY_NOT_PERMITTED');
    decision = escalate(decision, 'BLOCK');
  }

  if (!manifest.authorizedSettlementRails.includes(input.facts.settlementRail)) {
    reasonCodes.push('IMPC_UNSUPPORTED_SETTLEMENT_RAIL');
    decision = escalate(decision, 'BLOCK');
  }

  if (!manifest.applicableJurisdictions.includes(input.facts.jurisdiction)) {
    reasonCodes.push('IMPC_JURISDICTION_INCOMPATIBLE');
    decision = escalate(decision, 'BLOCK');
  }

  for (const restriction of manifest.counterpartyRestrictions) {
    if (
      restriction.blockUnknownCounterparties &&
      !restriction.allowedBeneficiaryClasses.includes(input.facts.beneficiaryClass)
    ) {
      reasonCodes.push('IMPC_COUNTERPARTY_RESTRICTED');
      decision = escalate(decision, 'BLOCK');
    }
  }

  for (const limit of manifest.transactionLimits) {
    if (limit.window === 'PER_TRANSACTION' && limit.currency === input.facts.currency) {
      if (input.facts.minorUnits > BigInt(limit.maxMinorUnits)) {
        reasonCodes.push('IMPC_PER_TX_LIMIT');
        decision = escalate(decision, 'BLOCK');
      }
    }
  }

  for (const approval of manifest.approvalRequirements) {
    if (approval.currency === input.facts.currency && input.facts.minorUnits > BigInt(approval.independentApprovalAboveMinorUnits)) {
      reasonCodes.push('IMPC_INDEPENDENT_APPROVAL_REQUIRED');
      decision = escalate(decision, 'REQUIRE_MANUAL_REVIEW');
    }
  }

  const agentQualification = input.facts.agentQualification;
  if (agentQualification) {
    const rule = manifest.agentAuthorizationRules.find((r) => r.qualification === agentQualification);
    if (!rule || rule.capability === 'NONE') {
      reasonCodes.push('IMPC_AGENT_CAPABILITY_DENIED');
      decision = escalate(decision, 'BLOCK');
    } else if (agentQualification === 'UNQUALIFIED') {
      const paymentLike =
        input.facts.actionType === 'INITIATE_PAYMENT' ||
        input.facts.actionType === 'EXECUTE_FX_QUOTE' ||
        input.facts.actionType === 'INTERNAL_TRANSFER';
      if (paymentLike || rule.capability !== 'READ_ONLY') {
        reasonCodes.push('IMPC_AGENT_CAPABILITY_DENIED');
        decision = escalate(decision, 'BLOCK');
      }
    } else if (
      agentQualification === 'QUALIFIED' &&
      rule.capability === 'PAYMENT_PROPOSAL' &&
      input.facts.actionType !== 'INITIATE_PAYMENT' &&
      (input.facts.actionType === 'POST_WITHDRAWAL' || input.facts.actionType === 'EXECUTE_FX_QUOTE')
    ) {
      reasonCodes.push('IMPC_AGENT_CAPABILITY_DENIED');
      decision = escalate(decision, 'BLOCK');
    }
    if (input.facts.agentSelfApproving === true) {
      reasonCodes.push('IMPC_AGENT_SELF_AUTHORIZATION');
      decision = escalate(decision, 'BLOCK');
    }
  }

  if (
    manifest.rejectStaleInstitutionalState &&
    input.facts.institutionalStateAgeMs !== undefined &&
    input.facts.institutionalStateAgeMs > manifest.institutionalStateMaxAgeMs
  ) {
    reasonCodes.push('IMPC_STALE_INSTITUTIONAL_STATE');
    decision = escalate(decision, 'BLOCK');
  }

  for (const agg of manifest.aggregateTransactionLimits) {
    if (!input.rates) {
      reasonCodes.push('IMPC_FX_VALUATION_MISSING');
      decision = escalate(decision, 'BLOCK');
      continue;
    }
    const result = exceedsAggregateLimit({
      spentMinorUnits: input.facts.dailySpentMinorUnits ?? 0n,
      transactionMinorUnits: input.facts.minorUnits,
      limit: agg,
      sourceCurrency: input.facts.currency,
      at: input.at,
      rates: input.rates,
      ...(input.facts.fxValuationStale !== undefined
        ? { stale: input.facts.fxValuationStale }
        : {}),
    });
    if (result.exceeded) {
      reasonCodes.push((result.reason ?? 'IMPC_AGGREGATE_LIMIT') as ImpcReasonCode);
      decision = escalate(decision, 'BLOCK');
    }
  }

  for (const rule of input.compiled.rules) {
    const outcome = evaluatePredicate(rule.predicate, factMap);
    if (outcome.ok && outcome.matched) {
      reasonCodes.push(rule.reasonCode);
      decision = escalate(decision, rule.effect);
    }
  }

  if (input.simulation) {
    reasonCodes.push('IMPC_SIMULATION_ONLY');
  }

  const commitment: PolicyVersionCommitment = buildPolicyCommitment({
    compiled: input.compiled,
    at: input.at,
    evidenceStandardRefs: manifest.requiredEvidenceStandards,
  });

  return Object.freeze({
    decision,
    reasonCodes: Object.freeze([...new Set(reasonCodes)]),
    layerDecisions: Object.freeze([]),
    policyCommitment: commitment,
    simulation: input.simulation === true,
  });
}