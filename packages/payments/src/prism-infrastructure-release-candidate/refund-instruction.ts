import { asUtcInstant } from '../../../domain/src/time.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { CurrencyCode } from '../../../domain/src/currency.ts';

import { refundKindAssumesChainReversal } from './taxonomy.ts';
import type { FinancialPartyRef, RefundAndReturnInstruction } from './types.ts';
import { freezeRefundAndReturnInstruction } from './types.ts';
import type { RefundReasonKind } from './taxonomy.ts';

export type RefundInstructionDraft = {
  readonly instructionId: string;
  readonly originalTransactionRef: string;
  readonly refundOrReturnId: string;
  readonly affectedParties: readonly FinancialPartyRef[];
  readonly originalFundingSource: RefundAndReturnInstruction['originalFundingSource'];
  readonly eligibleRefundAmountMinor: bigint;
  readonly currency: CurrencyCode;
  readonly refundReason: RefundReasonKind;
  readonly requiredApprovals: readonly string[];
  readonly settlementDependencies: readonly string[];
  readonly applicableFeesMinor: bigint;
  readonly evidenceReferences: readonly string[];
  readonly idempotencyKey: string;
  readonly createdAt: UtcInstant;
};

export type RefundValidationResult =
  | { readonly ok: true; readonly instruction: RefundAndReturnInstruction }
  | { readonly ok: false; readonly code: string };

export function buildRefundAndReturnInstruction(draft: RefundInstructionDraft): RefundValidationResult {
  if (draft.eligibleRefundAmountMinor <= 0n) {
    return { ok: false, code: 'REFUND_AMOUNT_NON_POSITIVE' };
  }
  if (!draft.originalTransactionRef || !draft.refundOrReturnId) {
    return { ok: false, code: 'MISSING_TRANSACTION_REFERENCES' };
  }
  if (!draft.idempotencyKey) {
    return { ok: false, code: 'IDEMPOTENCY_REQUIRED' };
  }
  if (refundKindAssumesChainReversal(draft.refundReason) && draft.originalFundingSource.nativeAssetInvolved) {
    return {
      ok: false,
      code: 'IRREVERSIBLE_CHAIN_TRANSFER_ASSUMED',
    };
  }
  if (draft.affectedParties.length === 0) {
    return { ok: false, code: 'AFFECTED_PARTIES_REQUIRED' };
  }
  return {
    ok: true,
    instruction: freezeRefundAndReturnInstruction(
      Object.freeze({
        schemaVersion: 'sunrey.refund-and-return-instruction.v1',
        instructionId: draft.instructionId,
        originalTransactionRef: draft.originalTransactionRef,
        refundOrReturnId: draft.refundOrReturnId,
        affectedParties: draft.affectedParties,
        originalFundingSource: draft.originalFundingSource,
        eligibleRefundAmountMinor: draft.eligibleRefundAmountMinor,
        currency: draft.currency,
        refundReason: draft.refundReason,
        requiredApprovals: draft.requiredApprovals,
        settlementDependencies: draft.settlementDependencies,
        applicableFeesMinor: draft.applicableFeesMinor,
        evidenceReferences: draft.evidenceReferences,
        idempotencyKey: draft.idempotencyKey,
        createdAt: asUtcInstant(draft.createdAt),
      }),
    ),
  };
}