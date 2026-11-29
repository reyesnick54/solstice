import { objectCommitmentId } from '@solstice/sff-shared-foundations';

import { VER_DELIVERY_EVIDENCE_KIND } from './constants.ts';
import type { VerEncryptedDeliveryEnvelope, VerifiedEconomicReceipt } from './types.ts';

export type VerDeliveryTracker = {
  readonly hasDelivered: (idempotencyKey: string) => boolean;
  readonly recordDelivery: (envelope: VerEncryptedDeliveryEnvelope) => void;
  readonly listByReceipt: (receiptId: string) => readonly VerEncryptedDeliveryEnvelope[];
};

export function createVerDeliveryTracker(): VerDeliveryTracker {
  const byKey = new Map<string, VerEncryptedDeliveryEnvelope>();
  const byReceipt = new Map<string, VerEncryptedDeliveryEnvelope[]>();

  return Object.freeze({
    hasDelivered(idempotencyKey: string) {
      return byKey.has(idempotencyKey);
    },
    recordDelivery(envelope: VerEncryptedDeliveryEnvelope) {
      if (byKey.has(envelope.idempotencyKey)) {
        return;
      }
      byKey.set(envelope.idempotencyKey, envelope);
      const list = byReceipt.get(envelope.receiptId) ?? [];
      byReceipt.set(envelope.receiptId, [...list, envelope]);
    },
    listByReceipt(receiptId: string) {
      return Object.freeze(byReceipt.get(receiptId) ?? []);
    },
  });
}

export function buildEncryptedNexusDelivery(input: {
  readonly receipt: VerifiedEconomicReceipt;
  readonly recipientIdentityRef: string;
  readonly senderIdentityRef: string;
  readonly deliveredAt: string;
  readonly idempotencyKey: string;
  readonly tracker: VerDeliveryTracker;
}): { readonly envelope: VerEncryptedDeliveryEnvelope; readonly duplicate: boolean; readonly financialEffect: false } {
  const duplicate = input.tracker.hasDelivered(input.idempotencyKey);
  const exportDigest = objectCommitmentId('SFF_NEXUS_ECONOMIC_MESSAGE_V1', {
    receiptId: input.receipt.receiptId,
    evidenceCommitment: input.receipt.evidenceCommitment,
    recipient: input.recipientIdentityRef,
  });
  const envelope: VerEncryptedDeliveryEnvelope = Object.freeze({
    deliveryId: objectCommitmentId('SFF_NEXUS_ECONOMIC_MESSAGE_V1', { kind: 'VER_DELIVERY', idempotencyKey: input.idempotencyKey }),
    receiptId: input.receipt.receiptId,
    recipientIdentityRef: input.recipientIdentityRef,
    ciphertextRef: `cipher:nexus:ver:${exportDigest.slice(0, 24)}`,
    deliveredAt: input.deliveredAt,
    idempotencyKey: input.idempotencyKey,
  });
  if (!duplicate) {
    input.tracker.recordDelivery(envelope);
  }
  return Object.freeze({
    envelope,
    duplicate,
    financialEffect: false,
  });
}

export const deliveryEvidenceKind = VER_DELIVERY_EVIDENCE_KIND;