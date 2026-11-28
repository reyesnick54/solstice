import {
  evaluateClosedNativeAdmission,
  isNativeTradingAllowlisted,
  normalizeNativeAssetId,
} from '@solstice/sunrey-chain/closed-native-economy';
import { assertNativeCustodyAssetId, type NativeCustodyAssetId } from './native-assets.ts';

export type NativeWalletCreditAttempt = {
  readonly ownerId: string;
  readonly assetId: string;
  readonly source: 'CHAIN' | 'EXTERNAL_DEPOSIT' | 'WRAPPED_SYNTHETIC' | 'BRIDGE';
  readonly scaledAmount: bigint;
};

export function guardNativeWalletCredit(attempt: NativeWalletCreditAttempt): {
  readonly credited: boolean;
  readonly assetId: NativeCustodyAssetId | null;
  readonly reasonCodes: readonly string[];
} {
  if (attempt.source === 'WRAPPED_SYNTHETIC' || attempt.source === 'BRIDGE') {
    const decision = evaluateClosedNativeAdmission({
      action: attempt.source === 'BRIDGE' ? 'PERMISSIONLESS_BRIDGE' : 'WRAP_EXTERNAL_AS_SYNTHETIC_NATIVE',
      nativeAssetId: attempt.assetId,
      wrapped: attempt.source === 'WRAPPED_SYNTHETIC',
      bridge: attempt.source === 'BRIDGE',
    });
    return Object.freeze({ credited: false, assetId: null, reasonCodes: decision.reasonCodes });
  }
  if (attempt.source === 'EXTERNAL_DEPOSIT' && !isNativeTradingAllowlisted(attempt.assetId)) {
    const decision = evaluateClosedNativeAdmission({
      action: 'CREDIT_EXTERNAL_AS_NATIVE_WALLET',
      nativeAssetId: attempt.assetId,
    });
    return Object.freeze({ credited: false, assetId: null, reasonCodes: decision.reasonCodes });
  }
  if (!isNativeTradingAllowlisted(attempt.assetId)) {
    return Object.freeze({
      credited: false,
      assetId: null,
      reasonCodes: Object.freeze(['NOT_ON_NATIVE_ALLOWLIST']),
    });
  }
  const normalized = normalizeNativeAssetId(attempt.assetId);
  if (!normalized) {
    return Object.freeze({
      credited: false,
      assetId: null,
      reasonCodes: Object.freeze(['NOT_ON_NATIVE_ALLOWLIST']),
    });
  }
  return Object.freeze({
    credited: true,
    assetId: assertNativeCustodyAssetId(normalized),
    reasonCodes: Object.freeze([]),
  });
}