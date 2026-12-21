import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateMultiAssetInstrument } from '../capital-market/multi-asset/validation.ts';
import type { CanonicalMultiAssetInstrument } from '../capital-market/multi-asset/types.ts';
import { evaluateFuturesListingAdmission } from '../capital-market/futures/contract-registry.ts';
import type { FuturesContractSpec } from '../capital-market/futures/types.ts';
import { evaluateListingGovernance, digitalAssetInstrument } from '../instruments.ts';
import {
  I1_LISTING_REASON,
  SKYREY_SPOT_ONLY_REASON,
  evaluateExchangeInstrumentI1Listing,
  evaluateMultiAssetInstrumentI1Listing,
  skyreyNonSpotViolation,
} from './i1-listing-guard.ts';

function multiAssetFixture(
  overrides: Partial<CanonicalMultiAssetInstrument> & Pick<CanonicalMultiAssetInstrument, 'instrumentId' | 'assetClass'>,
): CanonicalMultiAssetInstrument {
  const base: CanonicalMultiAssetInstrument = {
    schema: 'sunrey.capital-market.multi-asset.v1',
    instrumentId: overrides.instrumentId,
    symbol: overrides.symbol ?? 'TST',
    displayName: overrides.displayName ?? 'Test',
    assetClass: overrides.assetClass,
    jurisdiction: 'US',
    venue: Object.freeze({ venueId: 'SIM', mic: null, displayName: 'Simulation', exchange: null }),
    tradingCurrency: 'USD',
    settlementCurrency: 'USD',
    isin: null,
    figi: null,
    providerMappings: Object.freeze([Object.freeze({ providerId: 'fixture', symbol: 'TST', nativeId: null })]),
    underlyingInstrumentId: overrides.underlyingInstrumentId ?? null,
    baseAsset: overrides.baseAsset ?? null,
    quoteAsset: overrides.quoteAsset ?? null,
    contractMultiplier: overrides.contractMultiplier ?? (overrides.assetClass === 'FUTURE' ? 1 : null),
    tickSize: 1,
    lotSize: 1,
    minimumQuantity: 1,
    quantityScale: 0,
    priceScale: 2,
    expiration: overrides.assetClass === 'FUTURE' ? '2027-12-31T00:00:00.000Z' : null,
    firstNoticeDate: null,
    lastTradeDate: overrides.assetClass === 'FUTURE' ? '2027-12-30T00:00:00.000Z' : null,
    settlementType: 'CASH',
    contractMonth: overrides.assetClass === 'FUTURE' ? 'Z' : null,
    deliveryType: 'CASH',
    tradingCalendarRef: null,
    capability: Object.freeze({ marketData: 'SANDBOX', execution: 'NONE' }),
    status: 'ACTIVE',
    metadataAuthority: 'RESEARCH_REQUIRED',
  };
  return Object.freeze({ ...base, ...overrides });
}

describe('CIP I1 Exchange listing guards (Wave 3)', () => {
  it('rejects country integrity index future with I1_NO_SCORE_LINKED_REWARDS', () => {
    const record = multiAssetFixture({
      instrumentId: 'INDEX:US:COUNTRY_INTEGRITY:SIM',
      assetClass: 'INDEX',
      displayName: 'Country Integrity Index',
      underlyingInstrumentId: 'civic.subject:PUBLIC_AUTHORITY:us-congress',
    });
    const admission = evaluateMultiAssetInstrumentI1Listing(record);
    assert.equal(admission.allowed, false);
    if (!admission.allowed) {
      assert.equal(admission.reason, I1_LISTING_REASON);
    }
    const validation = validateMultiAssetInstrument(record);
    assert.equal(validation.ok, false);
    if (!validation.ok) {
      assert.equal(validation.code, I1_LISTING_REASON);
    }
  });

  it('rejects SKY perpetual with SKYREY_SPOT_ONLY', () => {
    const hit = skyreyNonSpotViolation({
      assetClass: 'FUTURE',
      instrumentId: 'FUTURES:GLOBAL:SKY-PERP:SIM',
      underlyingReference: 'SKYREY_COIN',
      baseAsset: 'SKYREY_COIN',
      quoteAsset: 'SIMULATION_USD',
    });
    assert.equal(hit.allowed, false);
    if (!hit.allowed) {
      assert.equal(hit.reason, SKYREY_SPOT_ONLY_REASON);
    }
  });

  it('rejects SKY-collateralised loan with SKYREY_SPOT_ONLY', () => {
    const hit = skyreyNonSpotViolation({
      instrumentId: 'LOAN:SKY-COLLATERAL:SIM',
      collateralAsset: 'SKYREY_COIN',
      baseAsset: 'SIMULATION_USD',
      quoteAsset: 'SKYREY_COIN',
    });
    assert.equal(hit.allowed, false);
    if (!hit.allowed) {
      assert.equal(hit.reason, SKYREY_SPOT_ONLY_REASON);
    }
  });

  it('rejects instrument metadata citing lens output with I1_NO_SCORE_LINKED_REWARDS', () => {
    const instrument = digitalAssetInstrument({
      instrumentId: 'digital:sky-lens-index',
      nativeAssetId: 'SUNREY_COIN',
      issuer: 'simulation.exchange',
      settlementAssets: ['SIMULATION_USD'],
    });
    const contaminated = Object.freeze({
      ...instrument,
      underlyingReference: 'pricing=lens_output:v1:country-gap',
    });
    const admission = evaluateExchangeInstrumentI1Listing(contaminated);
    assert.equal(admission.allowed, false);
    if (!admission.allowed) {
      assert.equal(admission.reason, I1_LISTING_REASON);
    }
    const governance = evaluateListingGovernance(contaminated);
    assert.equal(governance.accepted, false);
    assert.ok(governance.reasonCodes.includes(I1_LISTING_REASON));
  });

  it('allows legitimate SKYREY_COIN spot listing', () => {
    const instrument = digitalAssetInstrument({
      instrumentId: 'digital:skyrey-coin-usd-spot',
      nativeAssetId: 'SKYREY_COIN',
      issuer: 'simulation.exchange',
      settlementAssets: ['SIMULATION_USD'],
    });
    const admission = evaluateExchangeInstrumentI1Listing(instrument);
    assert.equal(admission.allowed, true);
    const governance = evaluateListingGovernance(instrument);
    assert.equal(governance.accepted, true);
    assert.ok(!governance.reasonCodes.includes(I1_LISTING_REASON));
    assert.ok(!governance.reasonCodes.includes(SKYREY_SPOT_ONLY_REASON));
  });

  it('rejects civic integrity futures contract registration', () => {
    const spec: FuturesContractSpec = Object.freeze({
      contractId: 'FUTURES:US:COUNTRYINTEGRITY_IDXZ2026:SIM',
      rootSymbol: 'COUNTRY_INTEGRITY_IDX',
      contractMonthCode: 'Z',
      contractYear: 2026,
      venue: Object.freeze({ venueId: 'SIM', mic: null, displayName: 'Sim', exchange: null }),
      currency: 'USD',
      multiplierMinorUnits: 1n,
      multiplierScale: 0,
      tickSizeMinorUnits: 1n,
      tickSizeScale: 0,
      settlementType: 'CASH',
      expirationDate: '2026-12-28T00:00:00.000Z' as never,
      firstNoticeDate: null,
      lastTradeDate: '2026-12-27T00:00:00.000Z' as never,
      identityKind: 'specific_contract',
      executable: true,
    });
    const admission = evaluateFuturesListingAdmission(spec);
    assert.equal(admission.ok, false);
    if (!admission.ok) {
      assert.equal(admission.reason, I1_LISTING_REASON);
    }
  });
});