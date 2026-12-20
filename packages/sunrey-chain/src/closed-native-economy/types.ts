/**
 * SFF3-003 — closed native-asset economic constitution.
 *
 * Extends Chunk 71 monetary policy. Classifications are metadata and policy
 * labels only. They do not mint, list, or authorize issuance.
 */

import type { CurrencyCode } from '@solstice/domain';
import type { NativeMonetaryAssetId } from '../economics/types.ts';

export const CLOSED_NATIVE_ECONOMY_SCHEMA = 'sunrey.closed-native-economy.v1' as const;
export const CLOSED_NATIVE_ECONOMY_REFERENCE = 'SFF3-003' as const;

export const MONETARY_ASSET_CLASSIFICATIONS = [
  'NATIVE_ECONOMIC_ASSET',
  'FIAT_ACCOUNTING_CURRENCY',
  'EXTERNAL_SETTLEMENT_INSTRUMENT',
  'INSTITUTIONAL_DEPOSIT_CLAIM',
  'NON_MONETARY_ECONOMIC_RIGHT',
  'PROHIBITED_EXTERNAL_CRYPTOCURRENCY',
  'UNKNOWN_OR_UNVERIFIED',
] as const;
export type MonetaryAssetClassification = (typeof MONETARY_ASSET_CLASSIFICATIONS)[number];

export const PROHIBITED_EXTERNAL_CRYPTO_IDENTIFIERS = Object.freeze({
  BTC: Object.freeze({ symbol: 'BTC', commonNames: ['Bitcoin', 'bitcoin'], networks: ['bitcoin'] as const }),
  ETH: Object.freeze({ symbol: 'ETH', commonNames: ['Ethereum', 'ether'], networks: ['ethereum'] as const }),
  SOL: Object.freeze({ symbol: 'SOL', commonNames: ['Solana'], networks: ['solana'] as const }),
} as const);
export type ProhibitedExternalCryptoSymbol = keyof typeof PROHIBITED_EXTERNAL_CRYPTO_IDENTIFIERS;

export const NATIVE_TRADING_ALLOWLIST_IDS: readonly NativeMonetaryAssetId[] = Object.freeze([
  'SUNREY_COIN',
  'MOONREY_COIN',
  'SKYREY_COIN',
]);

/** Simulation display aliases only. Public tickers remain NOT_ASSIGNED. */
export const NATIVE_TRADING_SIMULATION_ALIASES = Object.freeze({
  SUNREY_COIN: ['SR', 'SRC'],
  MOONREY_COIN: ['MR', 'MRC'],
  SKYREY_COIN: ['NOT_ASSIGNED'],
} as const satisfies Readonly<Record<NativeMonetaryAssetId, readonly string[]>>);

export const FORBIDDEN_NATIVE_EXCHANGE_ACTIONS = [
  'LIST_EXTERNAL_CRYPTO',
  'ADD_EXTERNAL_TRADING_PAIR',
  'MINT_EXTERNAL_ON_CHAIN',
  'WRAP_EXTERNAL_AS_SYNTHETIC_NATIVE',
  'CREDIT_EXTERNAL_AS_NATIVE_WALLET',
  'ALTER_NATIVE_SUPPLY_FROM_DEPOSIT',
  'PERMISSIONLESS_BRIDGE',
] as const;
export type ForbiddenNativeExchangeAction = (typeof FORBIDDEN_NATIVE_EXCHANGE_ACTIONS)[number];

export type ClosedNativeAdmissionRefusal =
  | 'PROHIBITED_EXTERNAL_CRYPTOCURRENCY'
  | 'NOT_ON_NATIVE_ALLOWLIST'
  | 'TICKER_IMPERSONATION'
  | 'CONTRACT_SPOOF'
  | 'WRAPPED_EXTERNAL_FORBIDDEN'
  | 'BRIDGE_FORBIDDEN'
  | 'DEPOSIT_MINT_FORBIDDEN'
  | 'GOVERNANCE_APPROVAL_MISSING'
  | 'PROVIDER_DISABLED'
  | 'SETTLEMENT_OUTSIDE_PRISM_BOUNDARY'
  | 'INFORMATION_RIGHT_PRESERVED';

export type FiatSettlementConsideration = {
  readonly classification: 'FIAT_ACCOUNTING_CURRENCY';
  readonly currencyCode: CurrencyCode;
  readonly settlesNativeTrade: true;
  readonly mintsNativeAsset: false;
  readonly altersNativeSupply: false;
};

export type EconomicRightsPreservationCheck = {
  readonly classification: 'NON_MONETARY_ECONOMIC_RIGHT';
  readonly marketFamily: string;
  readonly listingBlocked: false;
  readonly reason: 'NON_CURRENCY_OBJECT';
};