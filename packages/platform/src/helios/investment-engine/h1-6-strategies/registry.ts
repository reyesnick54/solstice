import { HELIOS_H1_STRATEGY_IDS } from '../taxonomy.ts';
import {
  HELIOS_H1_CASH_SWEEP_ID,
  HELIOS_H1_MULTI_ASSET_TREND_ID,
  HELIOS_H1_OPTION_INCOME_ID,
} from './constants.ts';

export const HELIOS_H1_STRATEGY_REGISTRY = Object.freeze({
  [HELIOS_H1_MULTI_ASSET_TREND_ID]: Object.freeze({
    strategyId: HELIOS_H1_MULTI_ASSET_TREND_ID,
    description: 'Multi-asset ETF trend sleeve (equity holdings source for covered calls).',
    exposesEquityHoldings: true,
  }),
  [HELIOS_H1_CASH_SWEEP_ID]: Object.freeze({
    strategyId: HELIOS_H1_CASH_SWEEP_ID,
    description: 'Cash sweep sleeve reserving deployable cash for cash-secured puts.',
    exposesCashReserves: true,
  }),
  [HELIOS_H1_OPTION_INCOME_ID]: Object.freeze({
    strategyId: HELIOS_H1_OPTION_INCOME_ID,
    description: 'Covered option income on trend holdings and broad ETF cash-secured puts.',
    requiresOptionsMandate: true,
  }),
});

export function isRegisteredH1Strategy(id: string): id is (typeof HELIOS_H1_STRATEGY_IDS)[number] {
  return (HELIOS_H1_STRATEGY_IDS as readonly string[]).includes(id);
}