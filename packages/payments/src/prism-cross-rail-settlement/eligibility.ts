import type { FinancialActionRequiringFunding, ObservedFinalityClassification } from './taxonomy.ts';
import { FINANCIAL_ACTIONS_REQUIRING_FUNDING } from './taxonomy.ts';
import type { FundingEligibilityDecision, FundingFinalityEvidence } from './types.ts';

const ACTION_MINIMUM: Readonly<Record<FinancialActionRequiringFunding, ObservedFinalityClassification>> =
  Object.freeze({
    FIAT_BALANCE_DISPLAY: 'PROVISIONAL_CREDIT',
    FIAT_SPENDING: 'OPERATIONAL_AVAILABILITY',
    NATIVE_ASSET_PURCHASE: 'CONTRACTUAL_SETTLEMENT_FINALITY',
    NATIVE_ASSET_DELIVERY: 'CONTRACTUAL_SETTLEMENT_FINALITY',
    IRREVERSIBLE_EXTERNAL_WITHDRAWAL: 'ACCOUNTING_RECONCILIATION',
    MERCHANT_PAYOUT: 'CONTRACTUAL_SETTLEMENT_FINALITY',
    INSTITUTIONAL_SETTLEMENT: 'LEGAL_FINALITY',
  });

const FINALITY_RANK: Readonly<Record<ObservedFinalityClassification, number>> = Object.freeze({
  UNKNOWN: 0,
  TECHNICAL_TRANSACTION_ACCEPTANCE: 1,
  PROVIDER_CONFIRMATION: 2,
  PROVISIONAL_CREDIT: 3,
  OPERATIONAL_AVAILABILITY: 4,
  BLOCKCHAIN_FINALITY: 5,
  CONTRACTUAL_SETTLEMENT_FINALITY: 6,
  LEGAL_FINALITY: 7,
  ACCOUNTING_RECONCILIATION: 8,
});

function finalityMeetsRequirement(
  observed: ObservedFinalityClassification,
  required: ObservedFinalityClassification,
): boolean {
  return FINALITY_RANK[observed] >= FINALITY_RANK[required];
}

export function evaluateFundingEligibility(
  action: FinancialActionRequiringFunding,
  evidence: FundingFinalityEvidence,
): FundingEligibilityDecision {
  const minimum = ACTION_MINIMUM[action];
  const reasons: string[] = [];
  let permitted = finalityMeetsRequirement(evidence.observedFinalityClassification, minimum);

  if (evidence.reconciliationStatus === 'EXCEPTION' || evidence.reconciliationStatus === 'STALE') {
    reasons.push('reconciliation_not_clear');
    if (
      action === 'IRREVERSIBLE_EXTERNAL_WITHDRAWAL' ||
      action === 'NATIVE_ASSET_DELIVERY' ||
      action === 'INSTITUTIONAL_SETTLEMENT'
    ) {
      permitted = false;
    }
  }

  if (
    evidence.reversalExposureClassification === 'CHARGEBACK_WINDOW' ||
    evidence.reversalExposureClassification === 'PROVIDER_REVERSAL' ||
    evidence.reversalExposureClassification === 'BLOCKCHAIN_REORG_RISK'
  ) {
    if (
      action === 'NATIVE_ASSET_DELIVERY' ||
      action === 'IRREVERSIBLE_EXTERNAL_WITHDRAWAL' ||
      action === 'MERCHANT_PAYOUT'
    ) {
      permitted = false;
      reasons.push('reversal_exposure_blocks_irreversible_action');
    }
  }

  if (evidence.releasePolicy === 'RESTRICTED_PROVISIONAL') {
    if (action !== 'FIAT_BALANCE_DISPLAY' && action !== 'FIAT_SPENDING') {
      permitted = false;
      reasons.push('restricted_provisional_policy');
    }
  }

  if (!permitted && reasons.length === 0) {
    reasons.push('insufficient_funding_finality');
  }

  return Object.freeze({
    action,
    permitted,
    minimumFinalityRequired: minimum,
    observedFinality: evidence.observedFinalityClassification,
    releasePolicy: evidence.releasePolicy,
    reasons: Object.freeze(reasons),
  });
}

export function evaluateAllFundingEligibility(
  evidence: FundingFinalityEvidence,
): readonly FundingEligibilityDecision[] {
  return Object.freeze(
    FINANCIAL_ACTIONS_REQUIRING_FUNDING.map((action) => evaluateFundingEligibility(action, evidence)),
  );
}