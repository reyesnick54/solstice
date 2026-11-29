import type { NativeAssetSettlementInstruction } from './types.ts';

export type NativeWithdrawalControlInput = {
  readonly instruction: NativeAssetSettlementInstruction;
  readonly destinationAddress: string;
  readonly walletOwnerVerified: boolean;
  readonly availableNativeQuantity: bigint;
  readonly complianceCleared: boolean;
  readonly executionAuthorityPresent: boolean;
  readonly feeDisclosedMinor: bigint;
  readonly reservationCreated: boolean;
  readonly chainSubmissionRef: string | null;
  readonly finalitySatisfied: boolean;
  readonly reconciliationMatched: boolean;
};

export type NativeWithdrawalControlResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly code: string };

export function evaluateNativeWithdrawalControls(
  input: NativeWithdrawalControlInput,
): NativeWithdrawalControlResult {
  if (!input.walletOwnerVerified) {
    return { allowed: false, code: 'WALLET_OWNERSHIP_UNVERIFIED' };
  }
  if (input.availableNativeQuantity < input.instruction.executedNativeQuantity) {
    return { allowed: false, code: 'INSUFFICIENT_AVAILABLE_NATIVE' };
  }
  if (!input.destinationAddress || input.destinationAddress.length < 8) {
    return { allowed: false, code: 'INVALID_DESTINATION' };
  }
  if (!input.complianceCleared) {
    return { allowed: false, code: 'COMPLIANCE_BLOCKED' };
  }
  if (!input.executionAuthorityPresent) {
    return { allowed: false, code: 'EXECUTION_AUTHORITY_REQUIRED' };
  }
  if (input.feeDisclosedMinor < 0n) {
    return { allowed: false, code: 'FEE_DISCLOSURE_INVALID' };
  }
  if (!input.reservationCreated) {
    return { allowed: false, code: 'RESERVATION_REQUIRED' };
  }
  if (!input.chainSubmissionRef) {
    return { allowed: false, code: 'CHAIN_SUBMISSION_REQUIRED' };
  }
  if (!input.finalitySatisfied) {
    return { allowed: false, code: 'FINALITY_REQUIRED' };
  }
  if (!input.reconciliationMatched) {
    return { allowed: false, code: 'RECONCILIATION_MISMATCH' };
  }
  if (input.instruction.custodyAuthorization.unrestrictedPrivateKeyAccess !== false) {
    return { allowed: false, code: 'SIGNING_BOUNDARY_VIOLATION' };
  }
  return { allowed: true };
}