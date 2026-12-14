/** HELIOS investment engine — wire-up work packages H1.x (paper brokerage). */

export const HELIOS_INVESTMENT_ENGINE_SCHEMA = 'sunrey.helios.investment-engine.v1' as const;

export const HELIOS_H1_ALPACA_PROVIDER_ID = 'helios_alpaca_paper_v1' as const;

export const HELIOS_H1_STRATEGY_IDS = Object.freeze([
  'MULTI_ASSET_TREND',
  'CASH_SWEEP',
  'OPTION_INCOME',
] as const);

export type HeliosH1StrategyId = (typeof HELIOS_H1_STRATEGY_IDS)[number];

export const HELIOS_H1_OPTION_INCOME_RULE_ID = 'HELIOS_H1_OPTION_INCOME_V1' as const;

export const HELIOS_H1_OPTION_INCOME_QUALIFIED = 'HELIOS_H1_OPTION_INCOME_QUALIFIED' as const;
export const HELIOS_H1_OPTION_INCOME_BLOCKED = 'HELIOS_H1_OPTION_INCOME_BLOCKED' as const;

/** OCC-style option instrument id: OPTION:{underlying}:{CALL|PUT}:{expiry}:{strikeMinor} */
export function optionInstrumentId(input: {
  readonly underlying: string;
  readonly optionType: 'CALL' | 'PUT';
  readonly expiryDate: string;
  readonly strikeMinorUnits: string;
}): string {
  return `OPTION:${input.underlying}:${input.optionType}:${input.expiryDate}:${input.strikeMinorUnits}`;
}

export const OPTION_CONTRACT_SHARE_MULTIPLIER = 100n;