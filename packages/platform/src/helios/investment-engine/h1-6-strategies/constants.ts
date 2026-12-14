import { HELIOS_H1_OPTION_INCOME_RULE_ID } from '../taxonomy.ts';

export const HELIOS_H1_MULTI_ASSET_TREND_ID = 'MULTI_ASSET_TREND' as const;
export const HELIOS_H1_CASH_SWEEP_ID = 'CASH_SWEEP' as const;
export const HELIOS_H1_OPTION_INCOME_ID = 'OPTION_INCOME' as const;

export const HELIOS_H1_OPTION_INCOME_PARAMS_V1 = Object.freeze({
  ruleId: HELIOS_H1_OPTION_INCOME_RULE_ID,
  minDaysToExpiry: 30,
  maxDaysToExpiry: 45,
  /** Conservative short-call delta band in milli (0.20–0.30). */
  minShortCallDeltaMilli: 200,
  maxShortCallDeltaMilli: 300,
  maxShortPutDeltaMilli: 300,
  contractsPerLot: '1',
  optionLimitPremiumMinor: '200',
});

export const HELIOS_H1_BROAD_ETF_SYMBOLS = Object.freeze(['SPY', 'QQQ', 'IWM', 'VTI', 'VOO']);