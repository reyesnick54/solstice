import { Money } from '../../../money/src/money.ts';
import type { PaymentRouteEdge } from '../prism-route-optimizer/types.ts';
import { AMOUNT_GUARANTEE_CLASSES } from './taxonomy.ts';
import type { DestinationAmountDisclosure, DisclosedCostBreakdown } from './types.ts';

export function calculateDeterministicTotalCost(
  edges: readonly PaymentRouteEdge[],
  sourceCurrency: string,
): DisclosedCostBreakdown {
  let sourceFundingFeesMinor = 0n;
  let fxConversionSpreadMinor = 0n;
  let intermediaryFeesMinor = 0n;
  let externalSettlementCostsMinor = 0n;
  let destinationPayoutFeesMinor = 0n;
  let disclosedTaxesOrChargesMinor = 0n;

  for (const edge of edges) {
    const fixed = edge.fees.fixedFee.minorUnits;
    const variable =
      (edge.minAmount.minorUnits * BigInt(edge.fees.variableFeeBps)) / 10_000n;
    const spread =
      (edge.minAmount.minorUnits * BigInt(edge.fees.fxSpreadBps)) / 10_000n;
    sourceFundingFeesMinor += fixed / BigInt(edges.length > 1 ? edges.length : 1);
    intermediaryFeesMinor += variable;
    fxConversionSpreadMinor += spread;
    if (edge.settlementInstrument.includes('STABLECOIN')) {
      externalSettlementCostsMinor += 50n;
    }
    if (edge.payoutMethod === 'LOCAL_BANK_ACCOUNT' || edge.payoutMethod === 'REAL_TIME_PAYOUT') {
      destinationPayoutFeesMinor += 25n;
    }
  }

  const totalDisclosedFeesMinor =
    sourceFundingFeesMinor +
    fxConversionSpreadMinor +
    intermediaryFeesMinor +
    externalSettlementCostsMinor +
    destinationPayoutFeesMinor +
    disclosedTaxesOrChargesMinor;

  return Object.freeze({
    sourceFundingFeesMinor,
    fxConversionSpreadMinor,
    intermediaryFeesMinor,
    externalSettlementCostsMinor,
    destinationPayoutFeesMinor,
    disclosedTaxesOrChargesMinor,
    totalDisclosedFeesMinor,
    currency: sourceCurrency,
  });
}

export function buildDestinationAmountDisclosure(input: {
  readonly expectedDestinationMinor: bigint;
  readonly destinationCurrency: string;
  readonly quoteExecutable: boolean;
  readonly contractualGuaranteeRef: string | null;
}): DestinationAmountDisclosure {
  const expected = Money.fromMinorUnits(input.expectedDestinationMinor, input.destinationCurrency);
  const guaranteed =
    input.quoteExecutable && input.contractualGuaranteeRef
      ? expected
      : null;
  return Object.freeze({
    expectedDestinationAmount: expected,
    guaranteedDestinationAmount: guaranteed,
    guaranteeClass:
      guaranteed !== null
        ? AMOUNT_GUARANTEE_CLASSES.CONTRACTUALLY_GUARANTEED
        : AMOUNT_GUARANTEE_CLASSES.EXPECTED,
  });
}