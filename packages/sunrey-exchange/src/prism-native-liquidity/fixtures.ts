import { asLegalEntityId } from '../../../domain/src/legal-entity.ts';
import { asJurisdiction } from '../../../domain/src/jurisdiction.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { SUNREY_MOONREY_MARKET_ID } from '../ids.ts';
import type { LiquidityProviderRecord, MarketMakerMandate } from './types.ts';
import type { NativeLiquidityExecutionMethod } from './taxonomy.ts';

const SIMULATION_LP_CAPABILITIES = Object.freeze([
  'CENTRAL_LIMIT_ORDER_BOOK',
  'INSTITUTIONAL_RFQ',
] as const satisfies readonly NativeLiquidityExecutionMethod[]);

export function simulationLiquidityProvider(id: string, marketId = SUNREY_MOONREY_MARKET_ID): LiquidityProviderRecord {
  return Object.freeze({
    providerId: id,
    legalEntityId: asLegalEntityId(`le_${id}`),
    beneficialOwnershipVerificationRef: `bov_${id}`,
    jurisdiction: asJurisdiction('GB'),
    regulatoryEligibility: 'SIMULATION_QUALIFIED',
    authorizedMarkets: Object.freeze([marketId]),
    approvedTradingCapabilities: SIMULATION_LP_CAPABILITIES,
    fundingStatus: 'VERIFIED',
    nativeInventoryRefs: Object.freeze([`inv_native_${id}`]),
    fiatInventoryRefs: Object.freeze([`inv_fiat_${id}`]),
    exposureLimits: Object.freeze({
      maxNotionalMinor: 50_000_000_000n,
      maxPerMarketMinor: 10_000_000_000n,
    }),
    marketMakingAgreementRefs: Object.freeze([`mma_${id}`]),
    operationalStatus: 'QUALIFIED',
    securityQualification: 'SANDBOX',
    conflictOfInterestDisclosures: Object.freeze([]),
  });
}

export function simulationMarketMakerMandate(providerId: string, marketId = SUNREY_MOONREY_MARKET_ID): MarketMakerMandate {
  const from = asUtcInstant('2026-11-01T00:00:00.000Z');
  const expires = asUtcInstant('2027-11-01T00:00:00.000Z');
  return Object.freeze({
    mandateId: `mandate_${providerId}`,
    providerId,
    eligibleMarkets: Object.freeze([marketId]),
    maxInventory: 1_000_000_000n,
    maxPositionSize: 500_000_000n,
    maxOrderSize: 100_000_000n,
    maxOpenOrderExposure: 200_000_000n,
    permittedQuotationBehavior: 'TWO_SIDED',
    approvedPricingInputs: Object.freeze(['REFERENCE_MID', 'VOLATILITY_ESTIMATE']),
    spreadParametersBps: Object.freeze({ minimum: 5n, maximum: 500n }),
    maxCancelsPerMinute: 120n,
    maxLossMinor: 10_000_000n,
    counterpartyRestrictions: Object.freeze([]),
    emergencySuspensionRules: Object.freeze(['INVENTORY_LIMIT', 'LOSS_LIMIT']),
    effectiveFrom: from,
    expiresAt: expires,
  });
}