import type { ContractualDeliverySpecification, ContractualPricingRule, PaymentReleasePredicateInput, PaymentReleasePredicateResult } from './types.ts';
import { calculateEligiblePaymentMinor } from './accounting.ts';

export function evaluatePaymentReleasePredicate(
  predicateId: string,
  spec: ContractualDeliverySpecification,
  pricing: ContractualPricingRule,
  input: PaymentReleasePredicateInput,
  previouslyCompensatedQuantity: string,
): PaymentReleasePredicateResult {
  const reasons: string[] = [];
  const conditions = spec.paymentConditions;

  if (input.disputeStatus === 'OPEN') {
    reasons.push('DISPUTE_BLOCKS_RELEASE');
    return Object.freeze({
      eligible: false,
      eligibleAmountMinor: '0',
      reasons: Object.freeze(reasons),
      predicateId,
    });
  }

  if (conditions.requiresVerifiedDelivery && !input.verifiedServiceComplete && Number(input.verifiedDeliveryQuantity) <= 0) {
    reasons.push('VERIFIED_DELIVERY_REQUIRED');
  }

  if (conditions.requiresFinancialReservation && !input.financialReservationValid) {
    reasons.push('FINANCIAL_RESERVATION_INVALID');
  }

  if (conditions.requiresCustomerMandate && !input.customerMandateValid) {
    reasons.push('CUSTOMER_MANDATE_INVALID');
  }

  if (conditions.requiresInstitutionalApproval && !input.institutionalApprovalsPresent) {
    reasons.push('INSTITUTIONAL_APPROVAL_MISSING');
  }

  if (!input.complianceCleared) {
    reasons.push('COMPLIANCE_NOT_CLEARED');
  }

  if (!input.performanceThresholdMet && spec.performanceRequirements.length > 0) {
    reasons.push('PERFORMANCE_THRESHOLD_NOT_MET');
  }

  if (reasons.length > 0) {
    return Object.freeze({
      eligible: false,
      eligibleAmountMinor: '0',
      reasons: Object.freeze(reasons),
      predicateId,
    });
  }

  let eligibleMinor = '0';
  if (pricing.mode === 'PER_UNIT_MINOR' && pricing.unitPriceMinor) {
    eligibleMinor = calculateEligiblePaymentMinor(
      input.verifiedDeliveryQuantity,
      pricing.unitPriceMinor,
      previouslyCompensatedQuantity,
    );
  } else if (pricing.mode === 'FIXED_MINOR' && input.verifiedServiceComplete) {
    eligibleMinor = pricing.fixedAmountMinor ?? '0';
  }

  if (conditions.aggregateBudgetCapMinor !== null) {
    const cap = BigInt(conditions.aggregateBudgetCapMinor);
    if (BigInt(eligibleMinor) > cap) {
      reasons.push('EXCEEDS_AGGREGATE_BUDGET');
      return Object.freeze({
        eligible: false,
        eligibleAmountMinor: '0',
        reasons: Object.freeze(reasons),
        predicateId,
      });
    }
  }

  if (pricing.mode === 'PER_UNIT_MINOR' && pricing.unitPriceMinor) {
    const maxContractMinor =
      BigInt(Math.floor(Number(spec.contractedResourceQuantity))) * BigInt(pricing.unitPriceMinor);
    if (BigInt(eligibleMinor) > maxContractMinor) {
      reasons.push('EXCEEDS_CONTRACTED_PAYMENT');
      return Object.freeze({
        eligible: false,
        eligibleAmountMinor: '0',
        reasons: Object.freeze(reasons),
        predicateId,
      });
    }
  }

  return Object.freeze({
    eligible: true,
    eligibleAmountMinor: eligibleMinor,
    reasons: Object.freeze([]),
    predicateId,
  });
}