import { EXPOSURE_CATEGORIES } from './taxonomy.ts';
import type { BaselineObligations } from './obligations.ts';
import type { ExposureLimitEntry, RawExposureLine, SegregatedCustomerObligations } from './types.ts';

export const SFF3_030_FIXTURE_AS_OF = '2026-11-29T04:00:00.000Z' as const;
export const SFF3_030_FIXTURE_LEGAL_ENTITY = 'le:sunrey_operating' as const;

export function fixtureExposureLines(): readonly RawExposureLine[] {
  return Object.freeze([
    Object.freeze({
      dedupeKey: 'fiat:corp:usd',
      category: EXPOSURE_CATEGORIES.FIAT_ACCOUNT,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 5_000_000_00n,
      sourceRef: 'ledger:sim-treasury-usd',
      evidenceRef: 'ev:fixture-treasury-usd',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'native:market:sr',
      category: EXPOSURE_CATEGORIES.NATIVE_CRYPTO_MARKET,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 750_000_00n,
      sourceRef: 'exchange:native-sr-book',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'native:custody:inv',
      category: EXPOSURE_CATEGORIES.NATIVE_CUSTODY,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 200_000_00n,
      sourceRef: 'custody:native-inventory',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'mm:mandate:1',
      category: EXPOSURE_CATEGORIES.MARKET_MAKING_MANDATE,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 300_000_00n,
      sourceRef: 'exchange:mm-mandate-1',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'inst:settlement:usd',
      category: EXPOSURE_CATEGORIES.INSTITUTIONAL_SETTLEMENT,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 450_000_00n,
      sourceRef: 'atlas:inst-settlement',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'provider:stablecoin:usdc',
      category: EXPOSURE_CATEGORIES.EXTERNAL_STABLECOIN_PROVIDER,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 600_000_00n,
      sourceRef: 'prism:stablecoin-leg',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'pending:capsule:1',
      category: EXPOSURE_CATEGORIES.PENDING_SETTLEMENT_CAPSULE,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 125_000_00n,
      sourceRef: 'prism:settlement-capsule',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'fiat:corp:usd',
      category: EXPOSURE_CATEGORIES.FIAT_ACCOUNT,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 5_000_000_00n,
      sourceRef: 'ledger:sim-treasury-usd-dup',
      uncertain: false,
    }),
    Object.freeze({
      dedupeKey: 'recon:exception:1',
      category: EXPOSURE_CATEGORIES.RECONCILIATION_EXCEPTION,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      currency: 'USD',
      exposureMinor: 15_000_00n,
      sourceRef: 'atlas:recon-exception',
      uncertain: true,
    }),
  ]);
}

export function fixtureCustomerObligations(): SegregatedCustomerObligations {
  return Object.freeze({
    legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
    currency: 'USD',
    pendingPayoutsMinor: 890_000_00n,
    unsettledExchangeMinor: 310_000_00n,
    custodySegregatedMinor: 1_200_000_00n,
    asOf: SFF3_030_FIXTURE_AS_OF,
  });
}

export function fixtureBaselineObligations(): BaselineObligations {
  return Object.freeze({
    pendingCustomerPayoutsMinor: 890_000_00n,
    unsettledExchangeMinor: 310_000_00n,
    corporateTreasuryObligationsMinor: 200_000_00n,
    providerSettlementCommitmentsMinor: 175_000_00n,
    marketMakerCapitalMinor: 300_000_00n,
    reconciliationExposureMinor: 15_000_00n,
  });
}

export function fixtureExposureLimits(): readonly ExposureLimitEntry[] {
  return Object.freeze([
    Object.freeze({
      limitId: 'lim:platform:aggregate',
      exposureCategory: 'PLATFORM_AGGREGATE',
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      marketOrProviderRef: null,
      approvedMaximumMinor: 8_000_000_00n,
      warningThresholdMinor: 6_500_000_00n,
      suspensionThresholdMinor: 7_500_000_00n,
      measurementHorizonMs: 86_400_000,
      policyRef: 'policy:prism-treasury-v1',
      governanceApprovalRef: 'gov:fixture-approval',
      effectiveAt: SFF3_030_FIXTURE_AS_OF,
      expiresAt: null,
      escalationRequired: true,
      aggregateParentLimitId: null,
    }),
    Object.freeze({
      limitId: 'lim:provider:stablecoin',
      exposureCategory: EXPOSURE_CATEGORIES.EXTERNAL_STABLECOIN_PROVIDER,
      legalEntityId: SFF3_030_FIXTURE_LEGAL_ENTITY,
      marketOrProviderRef: 'provider:stablecoin:usdc',
      approvedMaximumMinor: 700_000_00n,
      warningThresholdMinor: 550_000_00n,
      suspensionThresholdMinor: 650_000_00n,
      measurementHorizonMs: 86_400_000,
      policyRef: 'policy:prism-provider-concentration-v1',
      governanceApprovalRef: 'gov:fixture-approval',
      effectiveAt: SFF3_030_FIXTURE_AS_OF,
      expiresAt: null,
      escalationRequired: true,
      aggregateParentLimitId: 'lim:platform:aggregate',
    }),
  ]);
}