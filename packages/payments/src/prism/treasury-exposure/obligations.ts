import type { StressObligationProjection } from './types.ts';
import type { StressScenarioKind } from './taxonomy.ts';
import { STRESS_SCENARIO_KINDS } from './taxonomy.ts';

export type BaselineObligations = {
  readonly pendingCustomerPayoutsMinor: bigint;
  readonly unsettledExchangeMinor: bigint;
  readonly corporateTreasuryObligationsMinor: bigint;
  readonly providerSettlementCommitmentsMinor: bigint;
  readonly marketMakerCapitalMinor: bigint;
  readonly reconciliationExposureMinor: bigint;
};

export function modelScenarioObligations(
  baseline: BaselineObligations,
  scenario: StressScenarioKind,
  priceShockBps: number,
): StressObligationProjection {
  let customer = baseline.pendingCustomerPayoutsMinor;
  let exchange = baseline.unsettledExchangeMinor;
  let corporate = baseline.corporateTreasuryObligationsMinor;
  let provider = baseline.providerSettlementCommitmentsMinor;
  let mmLoss = 0n;
  let recovery = 0n;

  if (
    scenario === STRESS_SCENARIO_KINDS.CONVERSION_DEMAND_SURGE_2X ||
    scenario === STRESS_SCENARIO_KINDS.CONVERSION_DEMAND_SURGE_5X
  ) {
    customer += customer / 2n;
    exchange += exchange / 3n;
  }
  if (scenario === STRESS_SCENARIO_KINDS.MAJOR_MARKET_MAKER_WITHDRAWAL) {
    mmLoss = baseline.marketMakerCapitalMinor / 2n;
  }
  if (scenario === STRESS_SCENARIO_KINDS.LIQUIDITY_PROVIDER_SIMULTANEOUS_EXIT) {
    provider += provider / 4n;
  }
  if (scenario === STRESS_SCENARIO_KINDS.PAYMENT_PROVIDER_INSOLVENCY) {
    provider += provider / 2n;
    recovery += 50_000_00n;
  }
  if (scenario === STRESS_SCENARIO_KINDS.ELEVATED_CARD_CHARGEBACKS) {
    corporate += corporate / 10n;
  }
  if (scenario === STRESS_SCENARIO_KINDS.CUSTODY_RECONCILIATION_DISCREPANCY) {
    recovery += baseline.reconciliationExposureMinor;
  }
  if (scenario === STRESS_SCENARIO_KINDS.COMBINED_MARKET_INFRA_STRESS) {
    customer += customer / 3n;
    exchange += exchange / 4n;
    corporate += corporate / 5n;
    recovery += 25_000_00n;
  }

  const priceFactor = BigInt(10_000 + priceShockBps);
  const nativeFunding = (exchange * priceFactor) / 10_000n;
  const requiredFiat = customer + corporate + provider + nativeFunding;

  return Object.freeze({
    pendingCustomerPayoutsMinor: customer,
    unsettledExchangeMinor: exchange,
    corporateTreasuryObligationsMinor: corporate,
    providerSettlementCommitmentsMinor: provider,
    marketMakerLossesMinor: mmLoss,
    requiredFiatFundingMinor: requiredFiat,
    reconciliationExposureMinor: baseline.reconciliationExposureMinor,
    recoveryCostsMinor: recovery,
  });
}