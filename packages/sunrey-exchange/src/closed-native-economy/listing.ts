import {
  evaluateClosedNativeAdmission,
  isNativeTradingAllowlisted,
  type ClosedNativeAdmissionDecision,
  type ExternalAssetIdentity,
} from '@solstice/sunrey-chain/closed-native-economy';
import type { ExchangeInstrument } from '../types-universal.ts';

export const CLOSED_NATIVE_LISTING_REASON = 'CLOSED_NATIVE_ECONOMY_DENIED' as const;

export function externalIdentityFromDigitalAsset(instrument: ExchangeInstrument): ExternalAssetIdentity | null {
  if (instrument.extension.kind !== 'DIGITAL_ASSET') {
    return null;
  }
  return Object.freeze({
    issuerId: instrument.issuerOrProvider,
    externalNetwork: 'exchange-listing',
    contractAddress: instrument.instrumentId.includes('0x') ? instrument.instrumentId : null,
    declaredSymbol: instrument.underlyingReference,
    instrumentId: instrument.instrumentId,
  });
}

export function evaluateClosedNativeListing(instrument: ExchangeInstrument): ClosedNativeAdmissionDecision {
  if (instrument.marketFamily !== 'DIGITAL_ASSET') {
    return Object.freeze({
      allowed: true,
      reasonCodes: Object.freeze([]),
      resolvedNativeAssetId: null,
      identityFingerprint: 'non-digital-asset',
    });
  }
  const identity = externalIdentityFromDigitalAsset(instrument);
  const nativeId =
    instrument.extension.kind === 'DIGITAL_ASSET' ? instrument.extension.nativeAssetId : instrument.underlyingReference;
  const wrapped =
    nativeId.toLowerCase().includes('wrapped') ||
    nativeId.toLowerCase().includes('wbtc') ||
    nativeId.toLowerCase().includes('weth');
  const bridge = instrument.instrumentId.toLowerCase().includes('bridge');
  return evaluateClosedNativeAdmission({
    action: 'NATIVE_LIST',
    ...(identity != null ? { identity } : {}),
    nativeAssetId: nativeId,
    marketFamily: instrument.marketFamily,
    wrapped,
    bridge,
  });
}

export function closedNativeListingReasonCodes(instrument: ExchangeInstrument): readonly string[] {
  const decision = evaluateClosedNativeListing(instrument);
  if (decision.allowed) {
    return Object.freeze([]);
  }
  return Object.freeze([CLOSED_NATIVE_LISTING_REASON, ...decision.reasonCodes]);
}

export function nativePairAllowlisted(baseAssetId: string, quoteAssetId: string): boolean {
  return isNativeTradingAllowlisted(baseAssetId) && (isNativeTradingAllowlisted(quoteAssetId) || isFiatQuote(quoteAssetId));
}

function isFiatQuote(assetId: string): boolean {
  return assetId === 'SIMULATION_USD' || assetId.endsWith('_CASH') || /^[A-Z]{3}$/.test(assetId);
}