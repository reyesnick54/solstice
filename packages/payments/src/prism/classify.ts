import {
  isNativeTradingAllowlisted,
  isProhibitedExternalCryptoSymbol,
  normalizeNativeAssetId,
  resolveNativeAssetFromLabel,
  type ExternalAssetIdentity,
  type MonetaryAssetClassification,
} from '@solstice/sunrey-chain/closed-native-economy';

import type { AssetAdmissionRequestedIdentity } from './firewall-types.ts';

export function classifyMonetaryAsset(input: AssetAdmissionRequestedIdentity): MonetaryAssetClassification {
  if (input.marketFamily && input.marketFamily !== 'DIGITAL_ASSET') {
    return 'NON_MONETARY_ECONOMIC_RIGHT';
  }

  const symbol = (input.declaredSymbol ?? input.nativeAssetId ?? '').toUpperCase();
  const native = normalizeNativeAssetId(symbol) ?? resolveNativeAssetFromLabel(symbol);
  if (native && isNativeTradingAllowlisted(native)) {
    return 'NATIVE_ECONOMIC_ASSET';
  }

  if (symbol && isProhibitedExternalCryptoSymbol(symbol)) {
    return 'PROHIBITED_EXTERNAL_CRYPTOCURRENCY';
  }

  if (/^[A-Z]{3}$/.test(symbol) || symbol === 'SIMULATION_USD' || symbol.endsWith('_CASH')) {
    return 'FIAT_ACCOUNTING_CURRENCY';
  }

  const hasVerifiedSettlementKeys =
    Boolean(input.issuerId) &&
    Boolean(input.externalNetwork) &&
    Boolean(input.providerReference) &&
    input.contractIdentifier !== undefined;
  if (hasVerifiedSettlementKeys) {
    return 'EXTERNAL_SETTLEMENT_INSTRUMENT';
  }

  if (input.issuerId && input.externalNetwork && !input.contractIdentifier) {
    return 'UNKNOWN_OR_UNVERIFIED';
  }

  if (symbol && !native && input.actionHintsDepositClaim) {
    return 'INSTITUTIONAL_DEPOSIT_CLAIM';
  }

  if (symbol && !native) {
    if (/^(WBTC|WETH|WSOL|USDC|USDT)$/i.test(symbol)) {
      return 'PROHIBITED_EXTERNAL_CRYPTOCURRENCY';
    }
    return 'UNKNOWN_OR_UNVERIFIED';
  }

  return 'UNKNOWN_OR_UNVERIFIED';
}

export type ClassifyHints = {
  readonly actionHintsDepositClaim?: boolean;
  readonly providerReference?: string;
};

export function toExternalAssetIdentity(
  input: AssetAdmissionRequestedIdentity & ClassifyHints,
): ExternalAssetIdentity | undefined {
  if (!input.declaredSymbol && !input.nativeAssetId) {
    return undefined;
  }
  return Object.freeze({
    issuerId: input.issuerId ?? 'unknown-issuer',
    externalNetwork: input.externalNetwork ?? 'unverified',
    contractAddress: input.contractIdentifier ?? null,
    declaredSymbol: input.declaredSymbol ?? input.nativeAssetId ?? '',
    ...(input.instrumentId != null ? { instrumentId: input.instrumentId } : {}),
  });
}