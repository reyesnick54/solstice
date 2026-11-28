import type { NativeMonetaryAssetId } from '../economics/types.ts';
import { evaluateClosedNativeAdmission } from './admission.ts';

export type DepositMintGuardInput = {
  readonly source: 'FIAT_DEPOSIT' | 'STABLECOIN_DEPOSIT' | 'EXTERNAL_PAYMENT' | 'ECONOMIC_OBSERVATION';
  readonly nativeAssetId: NativeMonetaryAssetId;
  readonly confirmationId: string;
  readonly amountMinor?: bigint;
};

export type DepositMintGuardDecision = {
  readonly mayMintNative: false;
  readonly mayCreditNativeWalletFromExternalCrypto: false;
  readonly reasonCodes: readonly string[];
};

export function evaluateDepositMintGuard(input: DepositMintGuardInput): DepositMintGuardDecision {
  const admission = evaluateClosedNativeAdmission({
    action: 'ALTER_NATIVE_SUPPLY_FROM_DEPOSIT',
    nativeAssetId: input.nativeAssetId,
  });
  const reasons = [...admission.reasonCodes, 'NATIVE_SUPPLY_CHANGE_REQUIRES_GOVERNED_ISSUANCE'];
  if (input.source === 'ECONOMIC_OBSERVATION') {
    reasons.push('OBSERVATION_CANNOT_MINT');
  }
  if (input.source === 'STABLECOIN_DEPOSIT' || input.source === 'EXTERNAL_PAYMENT') {
    reasons.push('SETTLEMENT_CONFIRMATION_NOT_ISSUANCE');
  }
  return Object.freeze({
    mayMintNative: false,
    mayCreditNativeWalletFromExternalCrypto: false,
    reasonCodes: Object.freeze([...new Set(reasons)]),
  });
}