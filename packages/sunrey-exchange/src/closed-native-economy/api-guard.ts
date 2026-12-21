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

export type SkyreyConsumerApiGuardInput = {
  readonly route: string;
  readonly nativeAssetId: string;
  readonly marketId: string;
  readonly tradingProfile: 'simulation' | 'testnet' | 'live';
};

export function guardSkyreyConsumerApi(input: SkyreyConsumerApiGuardInput): ExchangeApiGuardDecision {
  if (input.tradingProfile === 'live') {
    return Object.freeze({
      allowed: false,
      reasonCodes: Object.freeze(['skyrey-exchange-live-trading LICENSE_REQUIRED']),
    });
  }
  if (input.nativeAssetId !== 'SKYREY_COIN') {
    return Object.freeze({ allowed: false, reasonCodes: Object.freeze(['SKYREY_ASSET_REQUIRED']) });
  }
  if (!input.marketId.includes('skyrey-coin-simulation-usd')) {
    return Object.freeze({ allowed: false, reasonCodes: Object.freeze(['SKYREY_MARKET_NOT_LISTED']) });
  }
  const decision = evaluateClosedNativeAdmission({
    action: 'NATIVE_LIST',
    nativeAssetId: input.nativeAssetId,
    marketFamily: 'DIGITAL_ASSET',
  });
  return Object.freeze({
    allowed: decision.allowed,
    reasonCodes: decision.reasonCodes,
  });
}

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