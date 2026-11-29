import { evaluateClosedNativeAdmission } from '@solstice/sunrey-chain/closed-native-economy';
import type { NativeCustodyChainPort } from '@solstice/sunrey-chain';
import type { ExternalAssetIdentity } from '@solstice/sunrey-chain/closed-native-economy';
import { verifyNativeBlockchainTransaction, type NativeTxVerificationInput } from './verification.ts';

export type NativeDepositRecognitionInput = {
  readonly txId: string;
  readonly externalImpersonator?: ExternalAssetIdentity;
  readonly verification: NativeTxVerificationInput;
};

export type NativeDepositRecognitionResult =
  | { readonly credited: true; readonly eligibilityRef: string }
  | { readonly credited: false; readonly code: 'FAKE_TOKEN' | 'ADMISSION_DENIED' | 'TX_INVALID' };

export function recognizeNativeCustodyDeposit(
  chain: NativeCustodyChainPort,
  input: NativeDepositRecognitionInput,
  seenTxIds: ReadonlySet<string>,
): NativeDepositRecognitionResult {
  if (input.externalImpersonator) {
    const admission = evaluateClosedNativeAdmission({
      action: 'PRISM_SETTLEMENT',
      identity: input.externalImpersonator,
      marketFamily: 'DIGITAL_ASSET',
    });
    if (!admission.allowed) {
      return { credited: false, code: 'FAKE_TOKEN' };
    }
  }
  const admission = evaluateClosedNativeAdmission({
    action: 'PRISM_SETTLEMENT',
    nativeAssetId: input.verification.expectedAssetId,
    marketFamily: 'DIGITAL_ASSET',
  });
  if (!admission.allowed) {
    return { credited: false, code: 'ADMISSION_DENIED' };
  }
  const verified = verifyNativeBlockchainTransaction(chain, input.verification, seenTxIds);
  if (!verified.valid) {
    return { credited: false, code: 'TX_INVALID' };
  }
  return Object.freeze({
    credited: true,
    eligibilityRef: `deposit_eligible_${input.txId}`,
  });
}