import { asUtcInstant, type UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import type { PaymentRouteEdge } from '../prism-route-optimizer/types.ts';
import { QUOTE_CLASSIFICATIONS } from '../prism-route-optimizer/taxonomy.ts';
import { INTERNATIONAL_FX_EXECUTION_PLAN_SCHEMA } from './constants.ts';
import type { FxQuotationLeg, MultiLegFxExecutionPlan } from './types.ts';

export function buildMultiLegFxExecutionPlan(input: {
  readonly corridorId: string;
  readonly edges: readonly PaymentRouteEdge[];
  readonly createdAt: UtcInstant;
}): MultiLegFxExecutionPlan {
  const legs: FxQuotationLeg[] = [];
  let priorLegId: string | null = null;
  for (const [index, edge] of input.edges.entries()) {
    const legId = `leg-${index}`;
    const quoteExecutable = edge.quoteClassification === QUOTE_CLASSIFICATIONS.EXECUTABLE;
    const rateNum = edge.executableRateNumerator ?? 1n;
    const rateDen = edge.executableRateDenominator ?? 1n;
    const sourceMinor = edge.minAmount.minorUnits;
    const destMinor = (sourceMinor * rateNum) / rateDen;
    legs.push(
      Object.freeze({
        legId,
        sourceCurrency: edge.sourceCurrency,
        destinationCurrency: edge.destinationCurrency,
        sourceAmount: Money.fromMinorUnits(sourceMinor, edge.sourceCurrency),
        destinationAmount: Money.fromMinorUnits(destMinor, edge.destinationCurrency),
        rateNumerator: rateNum,
        rateDenominator: rateDen,
        providerId: edge.providerId,
        liquidityReservationRef: edge.evidenceRef,
        feesMinor: edge.fees.fixedFee.minorUnits,
        executionDeadline: edge.quoteExpiresAt ?? asUtcInstant('2099-01-01T00:00:00.000Z'),
        settlementDependencyLegIds: priorLegId ? Object.freeze([priorLegId]) : Object.freeze([]),
        reconciliationRequirement:
          edge.settlementInstrument.includes('STABLECOIN')
            ? 'MATCH_CHAIN_FINALITY'
            : 'MATCH_PROVIDER_ACK',
        quoteExecutable,
      }),
    );
    priorLegId = legId;
  }
  const planId = commitCanonical({
    domain: INTERNATIONAL_FX_EXECUTION_PLAN_SCHEMA,
    corridorId: input.corridorId,
    legs: legs.map((l) => l.legId),
  });
  return Object.freeze({
    schemaVersion: INTERNATIONAL_FX_EXECUTION_PLAN_SCHEMA,
    planId,
    corridorId: input.corridorId,
    legs: Object.freeze(legs),
    createdAt: input.createdAt,
  });
}

export function fxPlanHasExpiredLeg(plan: MultiLegFxExecutionPlan, now: UtcInstant): boolean {
  return plan.legs.some((leg) => now > leg.executionDeadline);
}