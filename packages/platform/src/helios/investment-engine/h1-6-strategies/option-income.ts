import type { UtcInstant } from '@solstice/domain';

import { optionInstrumentId } from '../taxonomy.ts';
import type { AlpacaPaperAdapter } from '../h1-1-alpaca/adapter.ts';
import { alpacaOptionOrderRequest } from '../h1-1-alpaca/adapter.ts';
import type { AlpacaOptionContract } from '../h1-1-alpaca/types.ts';
import type { HeliosInvestmentCollateralLedger } from '../h1-8-mandate/collateral-lock.ts';
import { evaluateOptionsMandateGate } from '../h1-8-mandate/options-gate.ts';
import type { HeliosInvestmentMandateExtension } from '../h1-8-mandate/types.ts';
import type { CompiledEconomicMandate } from '../../../mandate/types.ts';
import {
  HELIOS_H1_BROAD_ETF_SYMBOLS,
  HELIOS_H1_OPTION_INCOME_ID,
  HELIOS_H1_OPTION_INCOME_PARAMS_V1,
} from './constants.ts';

export type TrendHolding = {
  readonly symbol: string;
  readonly shares: bigint;
};

export type CashSweepReserve = {
  readonly symbol: string;
  readonly reservedCashMinor: bigint;
};

export type OptionIncomeProposalLeg = {
  readonly kind: 'COVERED_CALL' | 'CASH_SECURED_PUT';
  readonly contractId: string;
  readonly contracts: string;
  readonly reservationId: string;
  readonly rationale: string;
};

export type OptionIncomeCycleResult = {
  readonly strategyId: typeof HELIOS_H1_OPTION_INCOME_ID;
  readonly ruleId: string;
  readonly proposals: readonly OptionIncomeProposalLeg[];
  readonly executedOrderIds: readonly string[];
  readonly blockedReason: string | null;
};

function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00.000Z`);
  const b = Date.parse(`${to}T00:00:00.000Z`);
  return Math.round((b - a) / 86_400_000);
}

function pickContractInDeltaBand(input: {
  readonly contracts: readonly AlpacaOptionContract[];
  readonly quotes: Readonly<Map<string, { readonly deltaMilli: number }>>;
  readonly optionType: 'CALL' | 'PUT';
}): AlpacaOptionContract | null {
  const params = HELIOS_H1_OPTION_INCOME_PARAMS_V1;
  const filtered = input.contracts.filter((c) => {
    if (c.optionType !== input.optionType) return false;
    const q = input.quotes.get(c.contractId);
    if (!q) return false;
    if (input.optionType === 'CALL') {
      return q.deltaMilli >= params.minShortCallDeltaMilli && q.deltaMilli <= params.maxShortCallDeltaMilli;
    }
    return q.deltaMilli > 0 && q.deltaMilli <= params.maxShortPutDeltaMilli;
  });
  return filtered[0] ?? null;
}

export async function runOptionIncomeCycle(input: {
  readonly now: UtcInstant;
  readonly today: string;
  readonly economicMandate: CompiledEconomicMandate;
  readonly investmentMandate: HeliosInvestmentMandateExtension;
  readonly adapter: AlpacaPaperAdapter;
  readonly collateralLedger: HeliosInvestmentCollateralLedger;
  readonly trendHoldings: readonly TrendHolding[];
  readonly cashSweepReserves: readonly CashSweepReserve[];
  readonly expiryDate: string;
  readonly execute?: boolean;
}): Promise<OptionIncomeCycleResult> {
  const gate = evaluateOptionsMandateGate({
    economicMandate: input.economicMandate,
    investmentMandate: input.investmentMandate,
    strategyId: HELIOS_H1_OPTION_INCOME_ID,
  });
  if (!gate.permitted) {
    return Object.freeze({
      strategyId: HELIOS_H1_OPTION_INCOME_ID,
      ruleId: HELIOS_H1_OPTION_INCOME_PARAMS_V1.ruleId,
      proposals: Object.freeze([]),
      executedOrderIds: Object.freeze([]),
      blockedReason: gate.reason,
    });
  }

  const dte = daysBetween(input.today, input.expiryDate);
  const params = HELIOS_H1_OPTION_INCOME_PARAMS_V1;
  if (dte < params.minDaysToExpiry || dte > params.maxDaysToExpiry) {
    return Object.freeze({
      strategyId: HELIOS_H1_OPTION_INCOME_ID,
      ruleId: params.ruleId,
      proposals: Object.freeze([]),
      executedOrderIds: Object.freeze([]),
      blockedReason: `expiry dte ${dte} outside ${params.minDaysToExpiry}-${params.maxDaysToExpiry}`,
    });
  }

  const proposals: OptionIncomeProposalLeg[] = [];
  const executedOrderIds: string[] = [];

  for (const holding of input.trendHoldings) {
    if (holding.shares < 100n) continue;
    const listed = await input.adapter.listOptionContracts({
      underlying: holding.symbol,
      expiryFrom: input.expiryDate,
      expiryTo: input.expiryDate,
      optionType: 'CALL',
    });
    const quotesList = await input.adapter.getOptionQuotes({ contractIds: listed.map((c) => c.contractId) });
    const quoteMap = new Map(quotesList.map((q) => [q.contractId, q] as const));
    const picked = pickContractInDeltaBand({ contracts: listed, quotes: quoteMap, optionType: 'CALL' });
    if (!picked) continue;
    const reservationId = `col_cc_${holding.symbol}_${input.now}`;
    const leg: OptionIncomeProposalLeg = Object.freeze({
      kind: 'COVERED_CALL',
      contractId: picked.contractId,
      contracts: params.contractsPerLot,
      reservationId,
      rationale: `covered call on ${holding.symbol} held by MULTI_ASSET_TREND`,
    });
    proposals.push(leg);
    if (input.execute) {
      const order = await input.adapter.submitCoveredOptionOrder({
        request: alpacaOptionOrderRequest({
          clientOrderId: `opt_cc_${holding.symbol}_${input.now}`,
          contractId: picked.contractId,
          side: 'sell_to_open',
          contracts: params.contractsPerLot,
          limitPriceMinorUnits: params.optionLimitPremiumMinor,
          submittedAt: input.now,
        }),
        collateralLedger: input.collateralLedger,
        reservationId,
        lockedSharesForValidation: input.collateralLedger.activeLocks().lockedShares,
      });
      executedOrderIds.push(order.brokerOrderId);
    }
  }

  for (const reserve of input.cashSweepReserves) {
    if (!HELIOS_H1_BROAD_ETF_SYMBOLS.includes(reserve.symbol)) continue;
    if (reserve.reservedCashMinor < 45_000_00n) continue;
    const listed = await input.adapter.listOptionContracts({
      underlying: reserve.symbol,
      expiryFrom: input.expiryDate,
      expiryTo: input.expiryDate,
      optionType: 'PUT',
    });
    const quotesList = await input.adapter.getOptionQuotes({ contractIds: listed.map((c) => c.contractId) });
    const quoteMap = new Map(quotesList.map((q) => [q.contractId, q] as const));
    const picked = pickContractInDeltaBand({ contracts: listed, quotes: quoteMap, optionType: 'PUT' });
    if (!picked) continue;
    const reservationId = `col_csp_${reserve.symbol}_${input.now}`;
    const leg: OptionIncomeProposalLeg = Object.freeze({
      kind: 'CASH_SECURED_PUT',
      contractId: picked.contractId,
      contracts: params.contractsPerLot,
      reservationId,
      rationale: `cash-secured put on ${reserve.symbol} using CASH_SWEEP reserve`,
    });
    proposals.push(leg);
    if (input.execute) {
      const order = await input.adapter.submitCoveredOptionOrder({
        request: {
          ...alpacaOptionOrderRequest({
            clientOrderId: `opt_csp_${reserve.symbol}_${input.now}`,
            contractId: picked.contractId,
            side: 'sell_to_open',
            contracts: params.contractsPerLot,
            limitPriceMinorUnits: params.optionLimitPremiumMinor,
            submittedAt: input.now,
          }),
          cspAllowedUnderlyings: HELIOS_H1_BROAD_ETF_SYMBOLS,
        },
        collateralLedger: input.collateralLedger,
        reservationId,
        cspAllowedUnderlyings: HELIOS_H1_BROAD_ETF_SYMBOLS,
        lockedSharesForValidation: input.collateralLedger.activeLocks().lockedShares,
      });
      executedOrderIds.push(order.brokerOrderId);
    }
  }

  return Object.freeze({
    strategyId: HELIOS_H1_OPTION_INCOME_ID,
    ruleId: params.ruleId,
    proposals: Object.freeze(proposals),
    executedOrderIds: Object.freeze(executedOrderIds),
    blockedReason: null,
  });
}

export function buildFixtureSpyCallContract(expiryDate: string, strikeMinor: string): string {
  return optionInstrumentId({
    underlying: 'SPY',
    optionType: 'CALL',
    expiryDate,
    strikeMinorUnits: strikeMinor,
  });
}