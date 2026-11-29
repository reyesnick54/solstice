import { objectCommitmentId, protocolRecordToCanonical } from '@solstice/sff-shared-foundations';

import { VER_NON_FINAL_PAYMENT_CLASSIFICATIONS } from './constants.ts';
import type { VerHumanRepresentationV1, VerMachineExportV1, VerifiedEconomicReceipt } from './types.ts';

export function exportVerMachineV1(receipt: VerifiedEconomicReceipt): VerMachineExportV1 {
  const exportDigest = objectCommitmentId('SFF_ECONOMIC_RECEIPT_V1', {
    receipt: protocolRecordToCanonical(receipt as unknown as Record<string, unknown>),
  });
  return Object.freeze({
    exportFormat: 'nexus.ver.machine.v1',
    receipt,
    exportDigest,
  });
}

export function buildVerHumanRepresentation(
  receipt: VerifiedEconomicReceipt,
  verificationValid: boolean,
  offlinePartial: boolean,
  generatedAt: string,
): VerHumanRepresentationV1 {
  const nonFinal = (VER_NON_FINAL_PAYMENT_CLASSIFICATIONS as readonly string[]).includes(
    receipt.receiptClassification,
  );
  const summaryLines = Object.freeze([
    `Receipt ${receipt.receiptId}`,
    `Classification: ${receipt.receiptClassification}`,
    `Settlement: ${receipt.settlementClassification}`,
    `Reconciliation: ${receipt.reconciliationClassification}`,
    `Amount: ${receipt.financialAmount.amountMinor} ${receipt.financialAmount.assetId} (minor units)`,
    `Invoice ref: ${receipt.invoiceRef}`,
    nonFinal
      ? 'This receipt does not represent verified completed payment.'
      : 'Settlement state reflects signed canonical receipt data.',
    `Issued: ${receipt.createdAt}`,
    `Issuer: ${receipt.issuerIdentityRef}`,
  ]);
  return Object.freeze({
    format: 'nexus.ver.human.v1',
    receiptId: receipt.receiptId,
    title: 'NEXUS Verified Economic Receipt',
    summaryLines,
    verificationStatus: offlinePartial ? 'OFFLINE_PARTIAL' : verificationValid ? 'VERIFIED' : 'INVALID',
    generatedAt,
  });
}