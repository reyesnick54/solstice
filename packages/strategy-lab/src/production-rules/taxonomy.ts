/**
 * HELIOS production rule-based strategies — canonical strategy and capsule identifiers.
 */

export const HELIOS_PRODUCTION_RULE_STRATEGY_KINDS = Object.freeze([
  'MULTI_ASSET_TREND',
  'SECTOR_ROTATION',
  'CRYPTO_MOMENTUM_BREAKOUT',
  'CASH_SWEEP',
  'EARNINGS_DRIFT',
  'AI_RESEARCH_OVERLAY',
] as const);

export type HeliosProductionRuleStrategyKind = (typeof HELIOS_PRODUCTION_RULE_STRATEGY_KINDS)[number];

export const HELIOS_PR_MULTI_ASSET_TREND_V1 = 'HELIOS_PR_MULTI_ASSET_TREND_V1' as const;
export const HELIOS_PR_SECTOR_ROTATION_V1 = 'HELIOS_PR_SECTOR_ROTATION_V1' as const;
export const HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1 = 'HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1' as const;
export const HELIOS_PR_CASH_SWEEP_V1 = 'HELIOS_PR_CASH_SWEEP_V1' as const;
export const HELIOS_PR_EARNINGS_DRIFT_V1 = 'HELIOS_PR_EARNINGS_DRIFT_V1' as const;
export const HELIOS_PR_AI_RESEARCH_OVERLAY_V1 = 'HELIOS_PR_AI_RESEARCH_OVERLAY_V1' as const;

export const HELIOS_PR_RULE_IDS = Object.freeze([
  HELIOS_PR_MULTI_ASSET_TREND_V1,
  HELIOS_PR_SECTOR_ROTATION_V1,
  HELIOS_PR_CRYPTO_MOMENTUM_BREAKOUT_V1,
  HELIOS_PR_CASH_SWEEP_V1,
  HELIOS_PR_EARNINGS_DRIFT_V1,
  HELIOS_PR_AI_RESEARCH_OVERLAY_V1,
] as const);

export type HeliosProductionRuleId = (typeof HELIOS_PR_RULE_IDS)[number];

export const HELIOS_PR_RULE_VERSION = 'v1' as const;

export const HELIOS_PR_MULTI_ASSET_TREND_FAMILY_ID = 'sfam_helios_pr_multi_asset_trend' as const;
export const HELIOS_PR_SECTOR_ROTATION_FAMILY_ID = 'sfam_helios_pr_sector_rotation' as const;
export const HELIOS_PR_CRYPTO_MOMENTUM_FAMILY_ID = 'sfam_helios_pr_crypto_momentum_breakout' as const;
export const HELIOS_PR_CASH_SWEEP_FAMILY_ID = 'sfam_helios_pr_cash_sweep' as const;
export const HELIOS_PR_EARNINGS_DRIFT_FAMILY_ID = 'sfam_helios_pr_earnings_drift' as const;
export const HELIOS_PR_AI_OVERLAY_FAMILY_ID = 'sfam_helios_pr_ai_research_overlay' as const;

export const HELIOS_PR_MULTI_ASSET_TREND_CAPSULE_ID = 'scap_helios_pr_multi_asset_trend_v1' as const;
export const HELIOS_PR_SECTOR_ROTATION_CAPSULE_ID = 'scap_helios_pr_sector_rotation_v1' as const;
export const HELIOS_PR_CRYPTO_MOMENTUM_CAPSULE_ID = 'scap_helios_pr_crypto_momentum_breakout_v1' as const;
export const HELIOS_PR_CASH_SWEEP_CAPSULE_ID = 'scap_helios_pr_cash_sweep_v1' as const;
export const HELIOS_PR_EARNINGS_DRIFT_CAPSULE_ID = 'scap_helios_pr_earnings_drift_v1' as const;
export const HELIOS_PR_AI_OVERLAY_CAPSULE_ID = 'scap_helios_pr_ai_research_overlay_v1' as const;

export const HELIOS_PRODUCTION_RULES_QUALIFIED = 'HELIOS_PRODUCTION_RULES_QUALIFIED' as const;
export const HELIOS_PRODUCTION_RULES_BLOCKED = 'HELIOS_PRODUCTION_RULES_BLOCKED' as const;

export const H12_HISTORICAL_EVIDENCE_SCHEMA = 'sunrey.helios.h12.historical-market-history.v1' as const;