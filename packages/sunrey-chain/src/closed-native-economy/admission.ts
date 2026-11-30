import { createHash } from 'node:crypto';

import type { NativeMonetaryAssetId } from '../economics/types.ts';
import {
  isNativeTradingAllowlisted,
  isProhibitedExternalCryptoSymbol,
  normalizeNativeAssetId,
  resolveNativeAssetFromLabel,
} from './allowlist.ts';
import {
  FORBIDDEN_NATIVE_EXCHANGE_ACTIONS,
  PROHIBITED_EXTERNAL_CRYPTO_IDENTIFIERS,
  type ClosedNativeAdmissionRefusal,
  type ForbiddenNativeExchangeAction,
} from './types.ts';

export type ExternalAssetIdentity = {
  readonly issuerId: string;
  readonly externalNetwork: string;
  readonly contractAddress: string | null;
  readonly declaredSymbol: string;
  readonly instrumentId?: string;
};

export type ClosedNativeAdmissionDecision = {
  readonly allowed: boolean;
  readonly reasonCodes: readonly ClosedNativeAdmissionRefusal[];
  readonly resolvedNativeAssetId: NativeMonetaryAssetId | null;
  readonly identityFingerprint: string;
};

export function externalAssetFingerprint(identity: ExternalAssetIdentity): string {
  return createHash('sha256')
    .update(
      [
        identity.issuerId,
        identity.externalNetwork,
        identity.contractAddress ?? 'native',
        identity.declaredSymbol.toUpperCase(),
      ].join('\0'),
    )
    .digest('hex');
}

export function detectTickerImpersonation(identity: ExternalAssetIdentity): boolean {
  const resolved = resolveNativeAssetFromLabel(identity.declaredSymbol);
  const canonical =
    identity.declaredSymbol.toUpperCase() === 'SUNREY_COIN' ||
    identity.declaredSymbol.toUpperCase() === 'MOONREY_COIN' ||
    identity.declaredSymbol.toUpperCase() === 'SR' ||
    identity.declaredSymbol.toUpperCase() === 'MR';
  if (!canonical) {
    return false;
  }
  const allowlisted =
    identity.instrumentId != null &&
    (identity.instrumentId.includes('sunrey-coin') || identity.instrumentId.includes('moonrey-coin'));
  return resolved !== null && !allowlisted;
}

export function evaluateClosedNativeAdmission(input: {
  readonly action: ForbiddenNativeExchangeAction | 'NATIVE_LIST' | 'FIAT_SETTLEMENT' | 'PRISM_SETTLEMENT';
  readonly identity?: ExternalAssetIdentity;
  readonly nativeAssetId?: string;
  readonly marketFamily?: string;
  readonly wrapped?: boolean;
  readonly bridge?: boolean;
}): ClosedNativeAdmissionDecision {
  const reasons: ClosedNativeAdmissionRefusal[] = [];
  let resolved: NativeMonetaryAssetId | null = null;

  if (input.marketFamily && input.marketFamily !== 'DIGITAL_ASSET') {
    return Object.freeze({
      allowed: true,
      reasonCodes: Object.freeze([]),
      resolvedNativeAssetId: null,
      identityFingerprint: input.identity ? externalAssetFingerprint(input.identity) : 'non-currency',
    });
  }

  if (input.identity) {
    if (isProhibitedExternalCryptoSymbol(input.identity.declaredSymbol)) {
      reasons.push('PROHIBITED_EXTERNAL_CRYPTOCURRENCY');
    }
    const upper = input.identity.declaredSymbol.toUpperCase();
    for (const row of Object.values(PROHIBITED_EXTERNAL_CRYPTO_IDENTIFIERS)) {
      if (row.commonNames.some((name) => name.toUpperCase() === upper)) {
        reasons.push('PROHIBITED_EXTERNAL_CRYPTOCURRENCY');
      }
    }
    if (detectTickerImpersonation(input.identity)) {
      reasons.push('TICKER_IMPERSONATION');
    }
    if (
      input.identity.contractAddress &&
      input.identity.contractAddress.length > 0 &&
      !isNativeTradingAllowlisted(resolveNativeAssetFromLabel(input.identity.declaredSymbol) ?? '')
    ) {
      reasons.push('CONTRACT_SPOOF');
    }
  }

  if (input.wrapped) {
    reasons.push('WRAPPED_EXTERNAL_FORBIDDEN');
  }
  if (input.bridge) {
    reasons.push('BRIDGE_FORBIDDEN');
  }

  const rawCandidate =
    input.nativeAssetId ?? (input.identity ? resolveNativeAssetFromLabel(input.identity.declaredSymbol) : null);
  const candidate = rawCandidate ? normalizeNativeAssetId(rawCandidate) : null;
  if (candidate) {
    resolved = candidate;
  } else if (rawCandidate) {
    reasons.push('NOT_ON_NATIVE_ALLOWLIST');
  } else if (input.action === 'NATIVE_LIST' || (FORBIDDEN_NATIVE_EXCHANGE_ACTIONS as readonly string[]).includes(input.action)) {
    if (input.identity && isProhibitedExternalCryptoSymbol(input.identity.declaredSymbol)) {
      /* already recorded */
    } else if (!input.marketFamily || input.marketFamily === 'DIGITAL_ASSET') {
      reasons.push('NOT_ON_NATIVE_ALLOWLIST');
    }
  }

  if (input.action === 'ALTER_NATIVE_SUPPLY_FROM_DEPOSIT') {
    reasons.push('DEPOSIT_MINT_FORBIDDEN');
  }

  if (input.action === 'CREDIT_EXTERNAL_AS_NATIVE_WALLET') {
    reasons.push('SETTLEMENT_OUTSIDE_PRISM_BOUNDARY');
  }

  const unique = Object.freeze([...new Set(reasons)]);
  return Object.freeze({
    allowed: unique.length === 0,
    reasonCodes: unique,
    resolvedNativeAssetId: resolved,
    identityFingerprint: input.identity ? externalAssetFingerprint(input.identity) : 'none',
  });
}

export function refuseForbiddenNativeExchangeAction(action: ForbiddenNativeExchangeAction): ClosedNativeAdmissionDecision {
  return evaluateClosedNativeAdmission({ action, wrapped: action === 'WRAP_EXTERNAL_AS_SYNTHETIC_NATIVE', bridge: action === 'PERMISSIONLESS_BRIDGE' });
}