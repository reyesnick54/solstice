export const QUOTE_CLASSIFICATIONS = [
  'INDICATIVE',
  'EXECUTABLE_UNRESERVED',
  'EXECUTABLE_RESERVED',
  'EXPIRED',
  'WITHDRAWN',
  'FILLED',
  'PARTIALLY_FILLED',
] as const;

export type QuoteClassification = (typeof QUOTE_CLASSIFICATIONS)[number];

export const RESERVATION_LIFECYCLE = [
  'REQUESTED',
  'CONFIRMED',
  'ACTIVE',
  'PARTIALLY_CONSUMED',
  'CONSUMED',
  'RELEASE_PENDING',
  'RELEASED',
  'EXPIRED',
  'DISPUTED',
  'EXCEPTION',
] as const;

export type ReservationLifecycleState = (typeof RESERVATION_LIFECYCLE)[number];

export const LIQUIDITY_SOURCES = [
  'FIAT_AVAILABLE',
  'NATIVE_CUSTODY',
  'MARKET_MAKER_INVENTORY',
  'FIRM_RFQ',
  'EXTERNAL_PROVIDER',
  'INSTITUTIONAL_SETTLEMENT',
] as const;

export type LiquiditySource = (typeof LIQUIDITY_SOURCES)[number];

export const FORBIDDEN_EXECUTABLE_PRICE_SOURCES = [
  'PEVE',
  'PRODUCTIVE_ECONOMIC_VALUATION',
  'HIN_SCORE',
  'MOONREY_ECONOMIC_MEASUREMENT',
  'BLENDED_YIELD',
  'APY_REFERENCE',
] as const;

export type ForbiddenExecutablePriceSource = (typeof FORBIDDEN_EXECUTABLE_PRICE_SOURCES)[number];

export const ELIGIBLE_EXECUTABLE_PRICE_SOURCES = [
  'ORDER_BOOK_DEPTH',
  'FIRM_RFQ',
  'APPROVED_AUCTION',
  'AUTHENTICATED_PROVIDER_QUOTE',
] as const;

export type EligibleExecutablePriceSource = (typeof ELIGIBLE_EXECUTABLE_PRICE_SOURCES)[number];

export function isExecutableClassification(kind: QuoteClassification): boolean {
  return kind === 'EXECUTABLE_UNRESERVED' || kind === 'EXECUTABLE_RESERVED';
}

export function indicativeOnly(kind: QuoteClassification): boolean {
  return kind === 'INDICATIVE';
}