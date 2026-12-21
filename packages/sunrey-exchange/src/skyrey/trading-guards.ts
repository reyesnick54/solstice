/**
 * SkyRey Exchange constraints (Wave 3) — spot native pairs only; I1 score-blind listings.
 * legalReviewState: RESEARCH_REQUIRED
 */

import type { ExchangeInstrument } from '../types-universal.ts';
import { SKYREY_COIN_NATIVE_ASSET_ID } from '../ids.ts';

export const SKYREY_FORBIDDEN_UNDERLYING_PRODUCTS = Object.freeze([
  'FUTURE',
  'OPTION',
  'PERPETUAL',
  'MARGIN',
  'LENDING',
  'LEVERAGE',
  'INDEX',
] as const);

export type SkyreyTradingGuardFailure =
  | 'SKYREY_DERIVATIVE_FORBIDDEN'
  | 'CIVIC_MEASURE_INSTRUMENT_FORBIDDEN'
  | 'SKYREY_MAINNET_PROFILE_FORBIDDEN';

export function instrumentReferencesSkyreyCoin(instrument: ExchangeInstrument): boolean {
  if (instrument.extension.kind === 'DIGITAL_ASSET') {
    return instrument.extension.nativeAssetId === SKYREY_COIN_NATIVE_ASSET_ID;
  }
  return instrument.underlyingReference === SKYREY_COIN_NATIVE_ASSET_ID;
}

export function assertSkyreySpotOnlyInstrument(instrument: ExchangeInstrument): void {
  if (!instrumentReferencesSkyreyCoin(instrument)) {
    return;
  }
  if (instrument.extension.kind !== 'DIGITAL_ASSET') {
    throw Object.assign(new Error('SKYREY_DERIVATIVE_FORBIDDEN'), {
      code: 'SKYREY_DERIVATIVE_FORBIDDEN' satisfies SkyreyTradingGuardFailure,
    });
  }
  const productType = 'SPOT';
  if ((SKYREY_FORBIDDEN_UNDERLYING_PRODUCTS as readonly string[]).includes(productType)) {
    throw Object.assign(new Error('SKYREY_DERIVATIVE_FORBIDDEN'), {
      code: 'SKYREY_DERIVATIVE_FORBIDDEN' satisfies SkyreyTradingGuardFailure,
    });
  }
}

export function assertNoCivicMeasureInstrument(instrument: ExchangeInstrument): void {
  const haystack = `${instrument.instrumentId}|${instrument.underlyingReference}|${instrument.marketFamily}`.toLowerCase();
  if (
    haystack.includes('civic_measure') ||
    haystack.includes('civic-score') ||
    haystack.includes('lens_output') ||
    haystack.includes('verification_score')
  ) {
    throw Object.assign(new Error('CIVIC_MEASURE_INSTRUMENT_FORBIDDEN'), {
      code: 'CIVIC_MEASURE_INSTRUMENT_FORBIDDEN' satisfies SkyreyTradingGuardFailure,
    });
  }
}

export function assertSkyreySimulationProfile(tradingProfile: string): void {
  if (tradingProfile === 'live' || tradingProfile.includes('mainnet')) {
    throw Object.assign(new Error('SKYREY_MAINNET_PROFILE_FORBIDDEN'), {
      code: 'SKYREY_MAINNET_PROFILE_FORBIDDEN' satisfies SkyreyTradingGuardFailure,
    });
  }
}