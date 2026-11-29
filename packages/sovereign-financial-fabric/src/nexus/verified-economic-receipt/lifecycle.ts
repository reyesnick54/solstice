import { VER_LIFECYCLE_EVIDENCE_KIND } from './constants.ts';
import { receiptEvidenceCommitment, type VerReceiptBuildMaterial } from './commitment.ts';
import { signVerifiedEconomicReceipt } from './signing.ts';
import type {
  VerIssuerSigningSecret,
  VerReceiptHistoryEntry,
  VerifiedEconomicReceipt,
} from './types.ts';

export function appendVerReceiptHistory(
  history: readonly VerReceiptHistoryEntry[],
  receipt: VerifiedEconomicReceipt,
): readonly VerReceiptHistoryEntry[] {
  const entry: VerReceiptHistoryEntry = Object.freeze({
    receiptId: receipt.receiptId,
    receiptClassification: receipt.receiptClassification,
    evidenceCommitment: receipt.evidenceCommitment,
    createdAt: receipt.createdAt,
    supersededByReceiptId: receipt.supersededByReceiptId,
    disputeRef: receipt.disputeRef,
    refundRef: receipt.refundRef,
  });
  return Object.freeze([...history, entry]);
}

export function supersedeVerifiedReceipt(input: {
  readonly prior: VerifiedEconomicReceipt;
  readonly replacementMaterial: VerReceiptBuildMaterial;
  readonly signingSecret: VerIssuerSigningSecret;
  readonly supersededAt: string;
}): {
  readonly priorRecord: VerifiedEconomicReceipt;
  readonly replacement: VerifiedEconomicReceipt;
  readonly supersessionReceipt: VerifiedEconomicReceipt;
} {
  const replacement = signVerifiedEconomicReceipt(input.replacementMaterial, input.signingSecret);
  const supersessionReceipt = signVerifiedEconomicReceipt(
    {
      ...input.replacementMaterial,
      receiptClassification: 'SUPERSEDED',
      settlementClassification: input.prior.settlementClassification,
      correlationGraphCommitment: input.prior.correlationGraphCommitment,
      createdAt: input.supersededAt,
    },
    input.signingSecret,
  );
  return Object.freeze({
    priorRecord: input.prior,
    replacement,
    supersessionReceipt: Object.freeze({
      ...supersessionReceipt,
      supersededByReceiptId: replacement.receiptId,
    }),
  });
}

export function recordVerRefund(input: {
  readonly receipt: VerifiedEconomicReceipt;
  readonly refundMaterial: VerReceiptBuildMaterial;
  readonly signingSecret: VerIssuerSigningSecret;
  readonly refundRef: string;
}): VerifiedEconomicReceipt {
  const refunded = signVerifiedEconomicReceipt(
    {
      ...input.refundMaterial,
      receiptClassification: 'REFUNDED',
      settlementClassification: 'REFUNDED',
    },
    input.signingSecret,
  );
  void input.receipt;
  void input.refundRef;
  return refunded;
}

export function recordVerDispute(input: {
  readonly receipt: VerifiedEconomicReceipt;
  readonly disputeRef: string;
  readonly disputeMaterial: VerReceiptBuildMaterial;
  readonly signingSecret: VerIssuerSigningSecret;
}): VerifiedEconomicReceipt {
  const disputed = signVerifiedEconomicReceipt(
    {
      ...input.disputeMaterial,
      receiptClassification: 'DISPUTED',
      settlementClassification: 'DISPUTED',
      reconciliationClassification: 'DISPUTED',
    },
    input.signingSecret,
  );
  void input.receipt;
  void input.disputeRef;
  return disputed;
}

export function getVerReceiptHistory(receipts: readonly VerifiedEconomicReceipt[]): readonly VerReceiptHistoryEntry[] {
  return Object.freeze(
    receipts.map((receipt) =>
      Object.freeze({
        receiptId: receipt.receiptId,
        receiptClassification: receipt.receiptClassification,
        evidenceCommitment: receipt.evidenceCommitment,
        createdAt: receipt.createdAt,
        supersededByReceiptId: receipt.supersededByReceiptId,
        disputeRef: receipt.disputeRef,
        refundRef: receipt.refundRef,
      }),
    ),
  );
}

export const lifecycleEvidenceKind = VER_LIFECYCLE_EVIDENCE_KIND;