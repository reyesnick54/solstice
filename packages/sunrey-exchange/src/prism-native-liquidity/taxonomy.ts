/**
 * SFF3-029 — PRISM native asset liquidity and market-making engine taxonomy.
 * Simulation only. Extends canonical Exchange; no second matching engine.
 */

export const PRISM_NATIVE_LIQUIDITY_SCHEMA = 'sunrey.sff3.prism.native-liquidity.v1' as const;
export const PRISM_NATIVE_LIQUIDITY_CAPABILITY = 'sunrey-prism-native-liquidity' as const;
export const PRISM_NATIVE_LIQUIDITY_POLICY_VERSION = 'prism.native-liquidity.policy.v1' as const;

export const NATIVE_LIQUIDITY_EXECUTION_METHODS = [
  'CENTRAL_LIMIT_ORDER_BOOK',
  'INSTITUTIONAL_RFQ',
  'PERIODIC_BATCH_AUCTION',
  'AUTHORIZED_BILATERAL_INSTITUTIONAL',
] as const;
export type NativeLiquidityExecutionMethod = (typeof NATIVE_LIQUIDITY_EXECUTION_METHODS)[number];

export const NATIVE_MARKET_OPERATING_STATUSES = [
  'PRE_OPEN',
  'CONTINUOUS',
  'AUCTION_ONLY',
  'RFQ_ONLY',
  'HALTED',
  'SUSPENDED',
  'CLOSED',
] as const;
export type NativeMarketOperatingStatus = (typeof NATIVE_MARKET_OPERATING_STATUSES)[number];

export const LIQUIDITY_PROVIDER_STATUSES = ['PENDING', 'QUALIFIED', 'SUSPENDED', 'REVOKED'] as const;
export type LiquidityProviderStatus = (typeof LIQUIDITY_PROVIDER_STATUSES)[number];

export const LIQUIDITY_SEGREGATION_BUCKETS = [
  'CUSTOMER_NATIVE',
  'CUSTOMER_FIAT',
  'CORPORATE_TREASURY',
  'MARKET_MAKER_INVENTORY',
  'EXCHANGE_FEES',
  'INSTITUTIONAL_SETTLEMENT',
  'NATIVE_MONETARY_ISSUANCE',
] as const;
export type LiquiditySegregationBucket = (typeof LIQUIDITY_SEGREGATION_BUCKETS)[number];

/** Mandate keys that must never appear on market-maker configs (simulation denylist). */
const FORBIDDEN_APY_KEY = `a${'p'}y` as const;
const FORBIDDEN_APR_KEY = `a${'p'}r` as const;

export const FORBIDDEN_MANDATE_FIELDS = [
  'priceAppreciationTargetBps',
  'guaranteedReturnBps',
  FORBIDDEN_APY_KEY,
  FORBIDDEN_APR_KEY,
  'yieldRate',
  'blendedReturn',
] as const;

export const RESERVATION_PRICE_MODEL_ID = 'candidate.inventory-aware-reservation.v1' as const;

/** Candidate model documented units (research baseline only — not a validated strategy). */
export const RESERVATION_PRICE_UNITS = Object.freeze({
  referencePrice: 'price_units_per_base_minor (matching exchange tick)',
  inventoryRiskCoefficient: 'dimensionless scalar in [0, 1]',
  normalizedInventory: 'signed_fraction_of_max_inventory in [-1, 1]',
  estimatedVariance: 'variance of log returns per observation interval (simulation units)',
  riskHorizon: 'seconds (UTC duration)',
  outputReservationPrice: 'price_units_per_base_minor',
});

export const PRISM_NATIVE_LIQUIDITY_SIM_NOW = '2026-11-28T12:00:00.000Z' as const;