import { asUtcInstant, type UtcInstant } from '../../../domain/src/time.ts';
import { Money } from '../../../money/src/money.ts';
import { PAYMENT_ROUTE_GRAPH_VERSION } from './taxonomy.ts';
import { QUOTE_CLASSIFICATIONS } from './taxonomy.ts';
import type { PaymentRouteEdge, PaymentRouteGraph, PaymentRouteNode } from './types.ts';

function node(
  nodeId: string,
  kind: PaymentRouteNode['kind'],
  label: string,
  extra?: Pick<PaymentRouteNode, 'jurisdiction' | 'currency'>,
): PaymentRouteNode {
  return Object.freeze({ nodeId, kind, label, ...extra });
}

function edge(input: Omit<PaymentRouteEdge, 'edgeId'> & { readonly edgeId: string }): PaymentRouteEdge {
  return Object.freeze({ ...input });
}

export function buildPaymentRouteGraph(asOf: UtcInstant, edges: readonly PaymentRouteEdge[]): PaymentRouteGraph {
  const nodeIds = new Set<string>();
  for (const row of edges) {
    nodeIds.add(row.fromNodeId);
    nodeIds.add(row.toNodeId);
  }
  const nodes: PaymentRouteNode[] = [];
  for (const nodeId of nodeIds) {
    if (nodeId.startsWith('ccy:')) {
      nodes.push(node(nodeId, 'SOURCE_CURRENCY', nodeId.slice(4), { currency: nodeId.slice(4) }));
    } else if (nodeId.startsWith('dest:')) {
      nodes.push(node(nodeId, 'DESTINATION_CURRENCY', nodeId.slice(5), { currency: nodeId.slice(5) }));
    } else if (nodeId.startsWith('fund:')) {
      nodes.push(node(nodeId, 'FUNDING_METHOD', nodeId.slice(5)));
    } else if (nodeId.startsWith('prov:')) {
      nodes.push(node(nodeId, 'PROVIDER', nodeId.slice(5)));
    } else if (nodeId.startsWith('pay:')) {
      nodes.push(node(nodeId, 'PAYOUT_METHOD', nodeId.slice(4)));
    } else if (nodeId.startsWith('jur:')) {
      nodes.push(node(nodeId, 'JURISDICTION', nodeId.slice(4), { jurisdiction: nodeId.slice(4) }));
    } else {
      nodes.push(node(nodeId, 'SETTLEMENT_INSTRUMENT', nodeId));
    }
  }
  return Object.freeze({
    version: PAYMENT_ROUTE_GRAPH_VERSION,
    nodes: Object.freeze(nodes),
    edges: Object.freeze(edges.map((row) => Object.freeze({ ...row }))),
    asOf,
  });
}

export type UsdSarSimulationEdgeInput = {
  readonly edgeId: string;
  readonly providerId: string;
  readonly railLabel: string;
  readonly fundingMethod: string;
  readonly payoutMethod: string;
  readonly settlementInstrument: string;
  readonly fixedFeeUsdMinor: bigint;
  readonly variableFeeBps: number;
  readonly fxSpreadBps: number;
  readonly fxRateNum: bigint;
  readonly fxRateDen: bigint;
  readonly minUsdMinor: bigint;
  readonly maxUsdMinor: bigint;
  readonly settlementMs: bigint;
  readonly liquiditySarMinor: bigint;
  readonly reliabilityBps: number;
  readonly counterpartyRiskBps: number;
  readonly quoteClassification: PaymentRouteEdge['quoteClassification'];
  readonly quoteExpiresAt: UtcInstant | null;
  readonly providerAvailable: boolean;
  readonly jurisdictionOk: boolean;
};

export function usdSarEdge(input: UsdSarSimulationEdgeInput): PaymentRouteEdge {
  const quoteClassification =
    input.providerAvailable && input.jurisdictionOk
      ? input.quoteClassification
      : QUOTE_CLASSIFICATIONS.UNAVAILABLE;
  return edge({
    edgeId: input.edgeId,
    fromNodeId: 'ccy:USD',
    toNodeId: 'dest:SAR',
    providerId: input.providerId,
    sourceCurrency: 'USD',
    destinationCurrency: 'SAR',
    fundingMethod: input.fundingMethod,
    payoutMethod: input.payoutMethod,
    settlementInstrument: input.settlementInstrument,
    corridorId: 'US-SA-USD-SAR',
    jurisdiction: 'US-SA',
    fees: Object.freeze({
      fixedFee: Money.fromMinorUnits(input.fixedFeeUsdMinor, 'USD'),
      variableFeeBps: input.variableFeeBps,
      fxSpreadBps: input.fxSpreadBps,
    }),
    minAmount: Money.fromMinorUnits(input.minUsdMinor, 'USD'),
    maxAmount: Money.fromMinorUnits(input.maxUsdMinor, 'USD'),
    estimatedSettlementMs: input.settlementMs,
    liquidityCapacity: Money.fromMinorUnits(input.liquiditySarMinor, 'SAR'),
    finality: 'PROVISIONAL',
    counterpartyRiskBps: input.counterpartyRiskBps,
    operationalReliabilityBps: input.reliabilityBps,
    quoteClassification,
    quoteExpiresAt: input.quoteExpiresAt,
    executableRateNumerator: quoteClassification === QUOTE_CLASSIFICATIONS.EXECUTABLE ? input.fxRateNum : null,
    executableRateDenominator: quoteClassification === QUOTE_CLASSIFICATIONS.EXECUTABLE ? input.fxRateDen : null,
    evidenceRef: `ev_sim_${input.edgeId}`,
  });
}

export function createUsdSarSimulationGraph(now: UtcInstant): PaymentRouteGraph {
  const validExpiry = asUtcInstant('2026-11-29T23:59:59.000Z');
  const expired = asUtcInstant('2026-11-28T10:00:00.000Z');
  const fx375 = { fxRateNum: 375n, fxRateDen: 100n };

  const edges: PaymentRouteEdge[] = [
    usdSarEdge({
      edgeId: 'sim-intl-correspondent-usd-sar',
      providerId: 'SIM_CORRESPONDENT_BANK',
      railLabel: 'INTERNATIONAL_CORRESPONDENT',
      fundingMethod: 'BANK_ACCOUNT',
      payoutMethod: 'BANK_ACCOUNT',
      settlementInstrument: 'CORRESPONDENT_CREDIT',
      fixedFeeUsdMinor: 2_500n,
      variableFeeBps: 5,
      fxSpreadBps: 45,
      ...fx375,
      minUsdMinor: 100_00n,
      maxUsdMinor: 500_000_00n,
      settlementMs: 172_800_000n,
      liquiditySarMinor: 50_000_000_00n,
      reliabilityBps: 9_200,
      counterpartyRiskBps: 1_200,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
      quoteExpiresAt: validExpiry,
      providerAvailable: true,
      jurisdictionOk: true,
    }),
    usdSarEdge({
      edgeId: 'sim-regulated-remittance-usd-sar',
      providerId: 'SIM_REGULATED_REMITTANCE',
      railLabel: 'REGULATED_REMITTANCE',
      fundingMethod: 'BANK_ACCOUNT',
      payoutMethod: 'CASH_PICKUP',
      settlementInstrument: 'FIAT',
      fixedFeeUsdMinor: 1_200n,
      variableFeeBps: 12,
      fxSpreadBps: 80,
      ...fx375,
      minUsdMinor: 50_00n,
      maxUsdMinor: 10_000_00n,
      settlementMs: 3_600_000n,
      liquiditySarMinor: 8_000_000_00n,
      reliabilityBps: 8_800,
      counterpartyRiskBps: 1_800,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
      quoteExpiresAt: validExpiry,
      providerAvailable: true,
      jurisdictionOk: true,
    }),
    usdSarEdge({
      edgeId: 'sim-prism-stablecoin-usd-sar',
      providerId: 'SIM_PRISM_STABLECOIN_PROVIDER',
      railLabel: 'PRISM_EXTERNAL_STABLECOIN',
      fundingMethod: 'PRISM_PROVIDER_SETTLEMENT',
      payoutMethod: 'BANK_ACCOUNT',
      settlementInstrument: 'PRISM_PROVIDER_FIAT_FINALITY',
      fixedFeeUsdMinor: 800n,
      variableFeeBps: 8,
      fxSpreadBps: 25,
      ...fx375,
      minUsdMinor: 100_00n,
      maxUsdMinor: 250_000_00n,
      settlementMs: 1_800_000n,
      liquiditySarMinor: 30_000_000_00n,
      reliabilityBps: 8_500,
      counterpartyRiskBps: 2_200,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
      quoteExpiresAt: validExpiry,
      providerAvailable: true,
      jurisdictionOk: true,
    }),
    usdSarEdge({
      edgeId: 'sim-local-payout-partner-usd-sar',
      providerId: 'SIM_SA_LOCAL_PAYOUT',
      railLabel: 'LOCAL_PAYOUT_PARTNER',
      fundingMethod: 'INSTITUTIONAL_PREFUND',
      payoutMethod: 'BANK_ACCOUNT',
      settlementInstrument: 'LOCAL_CLEARING',
      fixedFeeUsdMinor: 600n,
      variableFeeBps: 6,
      fxSpreadBps: 55,
      ...fx375,
      minUsdMinor: 25_00n,
      maxUsdMinor: 50_000_00n,
      settlementMs: 7_200_000n,
      liquiditySarMinor: 12_000_000_00n,
      reliabilityBps: 8_700,
      counterpartyRiskBps: 1_500,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
      quoteExpiresAt: validExpiry,
      providerAvailable: true,
      jurisdictionOk: true,
    }),
    usdSarEdge({
      edgeId: 'sim-expired-fx-quote-usd-sar',
      providerId: 'SIM_STALE_FX_DESK',
      railLabel: 'FX_DESK_STALE',
      fundingMethod: 'BANK_ACCOUNT',
      payoutMethod: 'BANK_ACCOUNT',
      settlementInstrument: 'FIAT',
      fixedFeeUsdMinor: 400n,
      variableFeeBps: 3,
      fxSpreadBps: 10,
      ...fx375,
      minUsdMinor: 100_00n,
      maxUsdMinor: 1_000_000_00n,
      settlementMs: 86_400_000n,
      liquiditySarMinor: 100_000_000_00n,
      reliabilityBps: 9_000,
      counterpartyRiskBps: 900,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXPIRED,
      quoteExpiresAt: expired,
      providerAvailable: true,
      jurisdictionOk: true,
    }),
    usdSarEdge({
      edgeId: 'sim-low-liquidity-usd-sar',
      providerId: 'SIM_THIN_LIQUIDITY',
      railLabel: 'THIN_LIQUIDITY_DESK',
      fundingMethod: 'BANK_ACCOUNT',
      payoutMethod: 'BANK_ACCOUNT',
      settlementInstrument: 'FIAT',
      fixedFeeUsdMinor: 300n,
      variableFeeBps: 2,
      fxSpreadBps: 15,
      ...fx375,
      minUsdMinor: 100_00n,
      maxUsdMinor: 500_000_00n,
      settlementMs: 43_200_000n,
      liquiditySarMinor: 5_000_00n,
      reliabilityBps: 7_500,
      counterpartyRiskBps: 2_500,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
      quoteExpiresAt: validExpiry,
      providerAvailable: true,
      jurisdictionOk: true,
    }),
    usdSarEdge({
      edgeId: 'sim-prohibited-jurisdiction-usd-sar',
      providerId: 'SIM_BLOCKED_CORRIDOR',
      railLabel: 'BLOCKED_CORRIDOR',
      fundingMethod: 'BANK_ACCOUNT',
      payoutMethod: 'BANK_ACCOUNT',
      settlementInstrument: 'FIAT',
      fixedFeeUsdMinor: 100n,
      variableFeeBps: 1,
      fxSpreadBps: 5,
      ...fx375,
      minUsdMinor: 1_00n,
      maxUsdMinor: 1_000_000_00n,
      settlementMs: 3_600_000n,
      liquiditySarMinor: 100_000_000_00n,
      reliabilityBps: 9_500,
      counterpartyRiskBps: 500,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
      quoteExpiresAt: validExpiry,
      providerAvailable: true,
      jurisdictionOk: false,
    }),
    usdSarEdge({
      edgeId: 'sim-provider-down-usd-sar',
      providerId: 'SIM_PROVIDER_OFFLINE',
      railLabel: 'OFFLINE_PROVIDER',
      fundingMethod: 'BANK_ACCOUNT',
      payoutMethod: 'BANK_ACCOUNT',
      settlementInstrument: 'FIAT',
      fixedFeeUsdMinor: 50n,
      variableFeeBps: 1,
      fxSpreadBps: 5,
      ...fx375,
      minUsdMinor: 1_00n,
      maxUsdMinor: 1_000_000_00n,
      settlementMs: 3_600_000n,
      liquiditySarMinor: 100_000_000_00n,
      reliabilityBps: 9_000,
      counterpartyRiskBps: 800,
      quoteClassification: QUOTE_CLASSIFICATIONS.EXECUTABLE,
      quoteExpiresAt: validExpiry,
      providerAvailable: false,
      jurisdictionOk: true,
    }),
  ];

  return buildPaymentRouteGraph(now, edges);
}