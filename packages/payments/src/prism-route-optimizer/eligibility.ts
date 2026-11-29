import { isExpired } from '../../../config/src/clock.ts';
import { Money } from '../../../money/src/money.ts';
import { QUOTE_CLASSIFICATIONS } from './taxonomy.ts';
import type { PaymentRouteEdge, RouteEligibilityContext, RouteRejectionRecord } from './types.ts';

export function rejectEdge(
  edge: PaymentRouteEdge,
  sourceAmount: Money,
  context: RouteEligibilityContext,
): string | null {
  if (!context.assetFirewallOk) {
    return 'asset_firewall';
  }
  if (!context.customerEligible) {
    return 'customer_ineligible';
  }
  if (!context.institutionEligible) {
    return 'institution_ineligible';
  }
  if (!context.customerAccountActive) {
    return 'customer_account_inactive';
  }
  if (!context.complianceControlsOk) {
    return 'compliance_controls';
  }
  if (context.sanctionsHit) {
    return 'sanctions';
  }
  if (!context.providerAuthorized) {
    return 'provider_authorization';
  }
  if (edge.corridorId !== context.corridorId) {
    return 'corridor_mismatch';
  }
  if (edge.sourceCurrency !== sourceAmount.currency) {
    return 'source_currency_unsupported';
  }
  if (!context.permittedFundingMethods.includes(edge.fundingMethod)) {
    return 'funding_method_not_permitted';
  }
  if (context.permittedProviders !== null && !context.permittedProviders.includes(edge.providerId)) {
    return 'provider_not_permitted';
  }
  if (sourceAmount.cmp(edge.minAmount) < 0 || sourceAmount.cmp(edge.maxAmount) > 0) {
    return 'amount_bounds';
  }
  if (edge.quoteClassification === QUOTE_CLASSIFICATIONS.UNAVAILABLE) {
    return 'provider_unavailable';
  }
  if (edge.quoteClassification === QUOTE_CLASSIFICATIONS.EXPIRED) {
    return 'quote_expired';
  }
  if (edge.quoteExpiresAt !== null && isExpired(edge.quoteExpiresAt, context.now)) {
    return 'quote_expired';
  }
  if (context.acceptedQuoteRequired && !context.quoteAccepted) {
    return 'accepted_quote_required';
  }
  const destRequired = estimateDestinationMinor(edge, sourceAmount);
  if (destRequired > edge.liquidityCapacity.minorUnits) {
    return 'insufficient_liquidity';
  }
  if (context.institutionLiquidityRequired.minorUnits > context.riskLimitMinor) {
    return 'risk_limit';
  }
  return null;
}

export function filterEligibleEdges(input: {
  readonly edges: readonly PaymentRouteEdge[];
  readonly sourceAmount: Money;
  readonly context: RouteEligibilityContext;
}): { readonly eligible: readonly PaymentRouteEdge[]; readonly rejected: readonly RouteRejectionRecord[] } {
  const eligible: PaymentRouteEdge[] = [];
  const rejected: RouteRejectionRecord[] = [];
  for (const edge of input.edges) {
    const reason = rejectEdge(edge, input.sourceAmount, input.context);
    if (reason) {
      rejected.push(Object.freeze({ pathId: edge.edgeId, edgeId: edge.edgeId, reason }));
      continue;
    }
    eligible.push(edge);
  }
  return Object.freeze({
    eligible: Object.freeze(eligible),
    rejected: Object.freeze(rejected),
  });
}

export function estimateDestinationMinor(edge: PaymentRouteEdge, sourceAmount: Money): bigint {
  const variable = (sourceAmount.minorUnits * BigInt(edge.fees.variableFeeBps)) / 10_000n;
  const netSource = sourceAmount.minorUnits - edge.fees.fixedFee.minorUnits - variable;
  if (netSource <= 0n) {
    return 0n;
  }
  const num = edge.executableRateNumerator ?? 0n;
  const den = edge.executableRateDenominator ?? 1n;
  if (num === 0n) {
    return 0n;
  }
  const spreadFactor = 10_000n - BigInt(edge.fees.fxSpreadBps);
  const converted = (netSource * num * spreadFactor) / (den * 10_000n);
  return converted;
}

export function estimateTotalFees(edge: PaymentRouteEdge, sourceAmount: Money): Money {
  const variable = (sourceAmount.minorUnits * BigInt(edge.fees.variableFeeBps)) / 10_000n;
  const total = edge.fees.fixedFee.minorUnits + variable;
  return Money.fromMinorUnits(total, sourceAmount.currency);
}