import { evaluateClosedNativeAdmission, type ExternalAssetIdentity } from '@solstice/sunrey-chain/closed-native-economy';

export type ExchangeApiBypassAttempt = {
  readonly route: string;
  readonly method: string;
  readonly declaredSymbol?: string;
  readonly nativeAssetId?: string;
  readonly bypassHeader?: string;
};

export type ExchangeApiGuardDecision = {
  readonly allowed: boolean;
  readonly reasonCodes: readonly string[];
};

export function guardExchangeApiBypass(attempt: ExchangeApiBypassAttempt): ExchangeApiGuardDecision {
  if (attempt.bypassHeader === 'X-SUNREY-SKIP-LISTING-GOVERNANCE') {
    return Object.freeze({ allowed: false, reasonCodes: Object.freeze(['API_GOVERNANCE_BYPASS_FORBIDDEN']) });
  }
  const identity: ExternalAssetIdentity | undefined =
    attempt.declaredSymbol != null
      ? {
          issuerId: 'api-bypass-attempt',
          externalNetwork: attempt.route,
          contractAddress: null,
          declaredSymbol: attempt.declaredSymbol,
        }
      : undefined;
  const decision = evaluateClosedNativeAdmission({
    action: 'LIST_EXTERNAL_CRYPTO',
    ...(identity != null ? { identity } : {}),
    ...(attempt.nativeAssetId != null ? { nativeAssetId: attempt.nativeAssetId } : {}),
    marketFamily: 'DIGITAL_ASSET',
  });
  return Object.freeze({
    allowed: decision.allowed,
    reasonCodes: decision.reasonCodes,
  });
}