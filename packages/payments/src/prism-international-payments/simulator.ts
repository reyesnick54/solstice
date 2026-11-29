import { asUtcInstant, type UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import {
  buildPaymentRouteGraph,
  usdSarEdge,
  createUsdSarSimulationGraph,
} from '../prism-route-optimizer/graph.ts';
import { QUOTE_CLASSIFICATIONS } from '../prism-route-optimizer/taxonomy.ts';
import type { PaymentRouteGraph } from '../prism-route-optimizer/types.ts';

export const INTERNATIONAL_SIMULATOR_DISCLAIMER =
  'All corridor availability, FX rates, and fees are simulation fixtures. They do not represent live market data or licensed corridor activation.';

export type InternationalSimulatorCorridor = 'USD-EUR' | 'USD-SAR' | 'GBP-EUR';

export function internationalSimulationGraph(
  corridor: InternationalSimulatorCorridor,
  asOf: UtcInstant,
): PaymentRouteGraph {
  switch (corridor) {
    case 'USD-SAR':
      return createUsdSarSimulationGraph(asOf);
    case 'USD-EUR':
      return buildPaymentRouteGraph(
        asOf,
        Object.freeze([
          usdSarEdge({
            edgeId: 'sim-us-eur-bank',
            providerId: 'fixture-bank-us',
            railLabel: 'SWIFT_SIM',
            fundingMethod: 'BANK_ACCOUNT',
            payoutMethod: 'LOCAL_BANK_ACCOUNT',
            settlementInstrument: 'FIAT_NOSTRO',
            fixedFeeUsdMinor: 1500n,
            variableFeeBps: 12,
            fxSpreadBps: 18,
            fxRateNum: 92n,
            fxRateDen: 100n,
            minUsdMinor: 10_00n,
            maxUsdMinor: 50_000_00n,
            settlementMs: 86_400_000n,
            liquiditySarMinor: 10_000_000_000_00n,
            reliabilityBps: 9_200,
            counterpartyRiskBps: 120,
            quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
            quoteExpiresAt: asUtcInstant('2099-01-01T00:00:00.000Z'),
            providerAvailable: true,
            jurisdictionOk: true,
          }),
        ]).map((edge) =>
          Object.freeze({
            ...edge,
            corridorId: 'US-EU-USD-EUR',
            jurisdiction: 'US-DE',
            fromNodeId: 'ccy:USD',
            toNodeId: 'dest:EUR',
            destinationCurrency: 'EUR',
          }),
        ),
      );
    case 'GBP-EUR':
      return buildPaymentRouteGraph(
        asOf,
        Object.freeze([
          usdSarEdge({
            edgeId: 'sim-gb-eur-local',
            providerId: 'fixture-rail-eu-local',
            railLabel: 'SEPA_INST_SIM',
            fundingMethod: 'BANK_ACCOUNT',
            payoutMethod: 'REAL_TIME_PAYOUT',
            settlementInstrument: 'FIAT_NOSTRO',
            fixedFeeUsdMinor: 80n,
            variableFeeBps: 5,
            fxSpreadBps: 8,
            fxRateNum: 117n,
            fxRateDen: 100n,
            minUsdMinor: 5_00n,
            maxUsdMinor: 100_000_00n,
            settlementMs: 3_600_000n,
            liquiditySarMinor: 50_000_000_00n,
            reliabilityBps: 9_800,
            counterpartyRiskBps: 60,
            quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
            quoteExpiresAt: asUtcInstant('2099-01-01T00:00:00.000Z'),
            providerAvailable: true,
            jurisdictionOk: true,
          }),
        ]).map((edge) =>
          Object.freeze({
            ...edge,
            corridorId: 'GB-EU-GBP-EUR',
            jurisdiction: 'GB-DE',
            sourceCurrency: 'GBP',
            fromNodeId: 'ccy:GBP',
            toNodeId: 'dest:EUR',
            fees: Object.freeze({
              ...edge.fees,
              fixedFee: Money.fromMinorUnits(80n, 'GBP'),
            }),
            minAmount: Money.fromMinorUnits(5_00n, 'GBP'),
            maxAmount: Money.fromMinorUnits(100_000_00n, 'GBP'),
            liquidityCapacity: Money.fromMinorUnits(50_000_000_00n, 'EUR'),
          }),
        ),
      );
    default:
      return createUsdSarSimulationGraph(asOf);
  }
}

export function corridorSimulatorKey(
  corridorId: string,
): InternationalSimulatorCorridor | null {
  if (corridorId === 'US-SA-USD-SAR') return 'USD-SAR';
  if (corridorId === 'US-EU-USD-EUR') return 'USD-EUR';
  if (corridorId === 'GB-EU-GBP-EUR') return 'GBP-EUR';
  return null;
}