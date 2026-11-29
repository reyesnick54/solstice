import { NATIVE_LIQUIDITY_COVERAGE_DISCLAIMER, FIAT_SETTLEMENT_COVERAGE_DISCLAIMER } from './capability.ts';
import { applyLiquidityHaircutBps } from './haircuts.ts';
import type {
  FiatSettlementCoverage,
  LiquidityCoverageAssumptions,
  NativeLiquidityCoverage,
  SegregatedCustomerObligations,
  TreasuryExposureState,
} from './types.ts';

export function defaultNativeLiquidityAssumptions(): LiquidityCoverageAssumptions {
  return Object.freeze({
    stressHorizonMs: 86_400_000,
    permittedPriceImpactBps: 250,
    liquidityHaircutBps: 1500,
    counterpartyEligibleOnly: true,
    quoteExpiryMs: 30_000,
    demandScenarioRef: 'prism-treasury-exposure-default-demand-v1',
    marketDepthAssumption: 'Displayed depth discounted under stress; eligible quotes only',
    pricingAssumption: 'Simulation mid with stress slippage envelope',
    modelUncertaintyBps: 500,
  });
}

export function computeNativeLiquidityCoverage(input: {
  readonly eligibleExecutableFiatSideMinor: bigint;
  readonly projectedNativeSaleDemandFiatMinor: bigint;
  readonly stressLiquidityDeclineBps?: number;
  readonly assumptions?: LiquidityCoverageAssumptions;
}): NativeLiquidityCoverage {
  const assumptions = input.assumptions ?? defaultNativeLiquidityAssumptions();
  const stressBps = input.stressLiquidityDeclineBps ?? 0;
  const eligible = applyLiquidityHaircutBps(
    input.eligibleExecutableFiatSideMinor,
    assumptions.liquidityHaircutBps,
    stressBps,
  );
  const demand = input.projectedNativeSaleDemandFiatMinor;
  const ratioBps = demand > 0n ? Number((eligible * 10_000n) / demand) : null;
  void NATIVE_LIQUIDITY_COVERAGE_DISCLAIMER;
  return Object.freeze({
    metricKind: 'NATIVE_MARKET_EXECUTABLE_LIQUIDITY_COVERAGE',
    eligibleExecutableFiatSideMinor: eligible,
    projectedNativeSaleDemandFiatMinor: demand,
    ratioBps,
    assumptions,
    disclaimerRef: 'NATIVE_LIQUIDITY_COVERAGE_DISCLAIMER',
  });
}

export function computeFiatSettlementCoverage(input: {
  readonly state: TreasuryExposureState;
  readonly customer: SegregatedCustomerObligations;
  readonly modeledObligationsMinor: bigint;
}): FiatSettlementCoverage {
  void FIAT_SETTLEMENT_COVERAGE_DISCLAIMER;
  const eligible =
    input.state.availableCorporateCashMinor -
    input.state.reservedCorporateCashMinor -
    input.state.restrictedFundsMinor;
  const known =
    input.state.pendingSettlementObligationsMinor + input.state.institutionalSettlementExposureMinor;
  const customerReported =
    input.customer.pendingPayoutsMinor +
    input.customer.unsettledExchangeMinor +
    input.customer.custodySegregatedMinor;
  const corporateObligations = known + input.modeledObligationsMinor;
  const ratioBps = corporateObligations > 0n ? Number((eligible * 10_000n) / corporateObligations) : null;
  return Object.freeze({
    metricKind: 'FIAT_SETTLEMENT_COVERAGE',
    eligibleSettlementFundsMinor: eligible > 0n ? eligible : 0n,
    knownCorporateObligationsMinor: known,
    modeledCorporateObligationsMinor: input.modeledObligationsMinor,
    customerObligationsReportedSeparatelyMinor: customerReported,
    ratioBps,
    disclaimerRef: 'FIAT_SETTLEMENT_COVERAGE_DISCLAIMER',
  });
}