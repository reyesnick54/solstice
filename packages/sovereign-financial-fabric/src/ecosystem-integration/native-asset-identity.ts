import { NATIVE_EXCHANGE_ADMITTED_ASSETS, type NativeExchangeAdmittedAsset } from './constants.ts';

export type AssetAdmissionCheck = {
  readonly assetCode: string;
  readonly admittedToNativeExchange: boolean;
  readonly isExternalStablecoin: boolean;
};

const EXTERNAL_STABLECOIN_PREFIXES = ['USDC', 'USDT', 'DAI', 'EURC'] as const;

export function classifyNativeAssetAdmission(assetCode: string): AssetAdmissionCheck {
  const normalized = assetCode.toUpperCase();
  const admitted = (NATIVE_EXCHANGE_ADMITTED_ASSETS as readonly string[]).includes(normalized);
  const isExternalStablecoin = EXTERNAL_STABLECOIN_PREFIXES.some((p) => normalized.startsWith(p));
  return Object.freeze({
    assetCode: normalized,
    admittedToNativeExchange: admitted,
    isExternalStablecoin,
  });
}

export function assertExchangeNativeAssetOnly(assetCode: string): NativeExchangeAdmittedAsset | null {
  const check = classifyNativeAssetAdmission(assetCode);
  if (!check.admittedToNativeExchange) {
    return null;
  }
  return assetCode.toUpperCase() as NativeExchangeAdmittedAsset;
}