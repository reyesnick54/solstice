/**
 * CIP I1 at the Exchange listing surface — no tradable instrument may price civic measures.
 * SkyRey Coin is spot-only (no derivatives, margin, or lending).
 */

import { fieldNameViolatesI1 } from '@solstice/sunrey-chain/skyrey/emission';
import type { ExchangeInstrument } from '../types-universal.ts';
import type { CanonicalMultiAssetInstrument } from '../capital-market/multi-asset/types.ts';

export type ProductizedListingProbe = Readonly<{
  readonly instrumentId: string;
  readonly marketId: string;
  readonly baseAsset: string;
  readonly quoteAsset: string;
  readonly marketType: 'SPOT' | string;
  readonly feeScheduleId: string;
}>;

/** Named I1 refusal — matches `packages/civic-integrity/src/invariants.ts`. */
export const I1_LISTING_REASON = 'I1_NO_SCORE_LINKED_REWARDS' as const;

export const SKYREY_SPOT_ONLY_REASON = 'SKYREY_SPOT_ONLY' as const;

export const SKYREY_COIN_ASSET_ID = 'SKYREY_COIN' as const;

const CIVIC_INTEGRITY_MODULE_RE =
  /(?:@solstice\/civic-integrity|civic-integrity\/src\/(?:measures|lens|graph|gate)|sunrey\.civic)/i;

const CIVIC_MEASURE_LITERAL_RE =
  /\b(civic[_-]?(score|measure|lens|rank|gap|index)|lens[_-]?output|measure[_-]?ref|lens[_-]?ref|score[_-]?ref|country[_-]?(score|integrity)|integrity[_-]?index|countryintegrity)|country[_-]integrity/i;

const INSTITUTION_UNDERLYING_RE =
  /\b(?:civic\.)?subject(?:Ref|Id)?[:.]|(?:PUBLIC_AUTHORITY|INSTITUTION|JURISDICTION):[a-z0-9._-]+/i;

const DERIVATIVE_PRODUCT_RE =
  /\b(PERP(ETUAL)?|FUTURE|FUTURES|SWAP|OPTION|INDEX_FUTURE|MARGIN|LEVERAGED|LOAN|COLLATERALISED|COLLATERALIZED|LENDING)\b/i;

export type I1ListingRefusal = Readonly<{
  readonly allowed: false;
  readonly reason: typeof I1_LISTING_REASON | typeof SKYREY_SPOT_ONLY_REASON;
  readonly detail: string;
}>;

export type I1ListingAdmission = Readonly<{ readonly allowed: true }> | I1ListingRefusal;

function refuse(
  reason: typeof I1_LISTING_REASON | typeof SKYREY_SPOT_ONLY_REASON,
  detail: string,
): I1ListingRefusal {
  return Object.freeze({ allowed: false, reason, detail });
}

function admit(): I1ListingAdmission {
  return Object.freeze({ allowed: true });
}

function collectsStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 12 || value == null) {
    return;
  }
  if (typeof value === 'string') {
    out.push(value);
    return;
  }
  if (typeof value === 'bigint' || typeof value === 'number' || typeof value === 'boolean') {
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      collectsStrings(entry, out, depth + 1);
    }
    return;
  }
  if (typeof value === 'object') {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (fieldNameViolatesI1(key)) {
        out.push(key);
      }
      collectsStrings(entry, out, depth + 1);
    }
  }
}

export function civicListingViolationInText(text: string): string | null {
  const normalized = text.trim();
  if (!normalized) {
    return null;
  }
  if (CIVIC_INTEGRITY_MODULE_RE.test(normalized)) {
    return 'references civic-integrity measure, lens, or gate modules';
  }
  if (CIVIC_MEASURE_LITERAL_RE.test(normalized)) {
    return 'references civic score, measure, lens, rank, gap, or integrity index';
  }
  if (INSTITUTION_UNDERLYING_RE.test(normalized)) {
    return 'names a public institution or civic subject as an underlying';
  }
  return null;
}

export function scanTextBundleForI1(texts: readonly string[]): I1ListingAdmission {
  for (const text of texts) {
    const hit = civicListingViolationInText(text);
    if (hit) {
      return refuse(I1_LISTING_REASON, hit);
    }
  }
  return admit();
}

function assetReferencesSkyrey(...values: readonly (string | null | undefined)[]): boolean {
  for (const raw of values) {
    if (!raw) {
      continue;
    }
    const upper = raw.toUpperCase();
    if (upper === SKYREY_COIN_ASSET_ID || upper === 'SKYREY' || upper.startsWith('SKYREY_')) {
      return true;
    }
    if (/\bSKY[-_/]?(PERP|USD|USDT)\b/i.test(raw) && upper.includes('SKY')) {
      return true;
    }
  }
  return false;
}

export function skyreyNonSpotViolation(input: {
  readonly marketType?: 'SPOT' | string | null;
  readonly assetClass?: string | null;
  readonly instrumentId?: string | null;
  readonly underlyingReference?: string | null;
  readonly baseAsset?: string | null;
  readonly quoteAsset?: string | null;
  readonly settlementAssets?: readonly string[] | null;
  readonly collateralAsset?: string | null;
}): I1ListingAdmission {
  const usesSkyrey =
    assetReferencesSkyrey(
      input.baseAsset,
      input.quoteAsset,
      input.collateralAsset,
      input.underlyingReference,
      ...(input.settlementAssets ?? []),
    ) ||
    (input.instrumentId != null && assetReferencesSkyrey(input.instrumentId));

  if (!usesSkyrey) {
    return admit();
  }

  if (input.marketType != null && input.marketType !== 'SPOT') {
    return refuse(SKYREY_SPOT_ONLY_REASON, `SkyRey market type ${input.marketType} is not spot`);
  }

  const assetClass = input.assetClass?.toUpperCase() ?? '';
  if (assetClass === 'FUTURE' || assetClass === 'INDEX' || assetClass === 'OPTION') {
    return refuse(SKYREY_SPOT_ONLY_REASON, `SkyRey cannot underlie ${assetClass} products`);
  }

  const probe = [input.instrumentId, input.underlyingReference].filter(Boolean).join(' ');
  if (DERIVATIVE_PRODUCT_RE.test(probe)) {
    return refuse(SKYREY_SPOT_ONLY_REASON, 'SkyRey derivative, margin, or lending product');
  }

  return admit();
}

export function evaluateExchangeInstrumentI1Listing(instrument: ExchangeInstrument): I1ListingAdmission {
  const texts: string[] = [
    instrument.instrumentId,
    instrument.issuerOrProvider,
    instrument.underlyingReference,
    instrument.unit,
    ...instrument.settlementAssets,
    ...instrument.oraclePolicy.factTypes,
  ];
  collectsStrings(instrument.extension, texts);
  collectsStrings(instrument.oraclePolicy, texts);
  collectsStrings(instrument.deliveryPolicy, texts);
  collectsStrings(instrument.eligibilityPolicy, texts);
  const civic = scanTextBundleForI1(texts);
  if (!civic.allowed) {
    return civic;
  }

  const skyreyBase =
    instrument.extension.kind === 'DIGITAL_ASSET' ? instrument.extension.nativeAssetId : instrument.underlyingReference;
  return skyreyNonSpotViolation({
    marketType: 'SPOT',
    instrumentId: instrument.instrumentId,
    underlyingReference: instrument.underlyingReference,
    baseAsset: skyreyBase,
    quoteAsset: instrument.settlementAssets[0] ?? null,
    settlementAssets: instrument.settlementAssets,
  });
}

export function evaluateProductizedInstrumentI1Listing(instrument: ProductizedListingProbe): I1ListingAdmission {
  const texts = [
    instrument.instrumentId,
    instrument.marketId,
    instrument.baseAsset,
    instrument.quoteAsset,
    instrument.feeScheduleId,
  ];
  const civic = scanTextBundleForI1(texts);
  if (!civic.allowed) {
    return civic;
  }
  return skyreyNonSpotViolation({
    marketType: instrument.marketType,
    instrumentId: instrument.instrumentId,
    baseAsset: instrument.baseAsset,
    quoteAsset: instrument.quoteAsset,
    settlementAssets: [instrument.quoteAsset],
  });
}

export function evaluateMultiAssetInstrumentI1Listing(record: CanonicalMultiAssetInstrument): I1ListingAdmission {
  const texts = [
    record.instrumentId,
    record.symbol,
    record.displayName,
    record.underlyingInstrumentId ?? '',
    record.baseAsset ?? '',
    record.quoteAsset ?? '',
    record.jurisdiction,
    ...record.providerMappings.flatMap((row) => [row.providerId, row.symbol, row.nativeId ?? '']),
  ];
  const civic = scanTextBundleForI1(texts);
  if (!civic.allowed) {
    return civic;
  }
  return skyreyNonSpotViolation({
    assetClass: record.assetClass,
    instrumentId: record.instrumentId,
    underlyingReference: record.underlyingInstrumentId,
    baseAsset: record.baseAsset,
    quoteAsset: record.quoteAsset,
    settlementAssets: [record.settlementCurrency, record.tradingCurrency],
  });
}

export function i1ListingReasonCodes(admission: I1ListingAdmission): readonly string[] {
  if (admission.allowed) {
    return Object.freeze([]);
  }
  return Object.freeze([admission.reason]);
}