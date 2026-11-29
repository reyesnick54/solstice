import type { DeliveryEvidenceKind } from './taxonomy.ts';
import type { DeliveryEvidenceRecord } from './types.ts';

export function recordDeliveryEvidence(input: {
  readonly paymentIntentId: string;
  readonly kind: DeliveryEvidenceKind;
  readonly evidenceRef: string;
  readonly verified: boolean;
  readonly merchantAssertionOnly: boolean;
  readonly now: string;
}): DeliveryEvidenceRecord {
  return Object.freeze({
    evidenceId: `del:${input.paymentIntentId}:${input.kind}`,
    paymentIntentId: input.paymentIntentId,
    kind: input.kind,
    verified: input.verified,
    evidenceRef: input.evidenceRef,
    recordedAt: input.now,
    merchantAssertionOnly: input.merchantAssertionOnly,
  });
}

export function mayReleaseConditionalSettlement(evidence: readonly DeliveryEvidenceRecord[]): boolean {
  if (evidence.length === 0) {
    return false;
  }
  return evidence.some((row) => row.verified && !row.merchantAssertionOnly);
}

export function classifyFulfillmentOutcome(evidence: readonly DeliveryEvidenceRecord[]): 'FULL' | 'PARTIAL' | 'FAILED' | 'PENDING' {
  if (evidence.some((row) => row.kind === 'CANCELLATION' && row.verified)) {
    return 'FAILED';
  }
  if (evidence.some((row) => row.kind === 'PARTIAL_FULFILLMENT' && row.verified)) {
    return 'PARTIAL';
  }
  const successKinds: DeliveryEvidenceKind[] = [
    'SERVICE_COMPLETED',
    'PRODUCT_DISPATCHED',
    'DIGITAL_SERVICE_DELIVERED',
    'CAPACITY_UTILIZED',
    'BOOKING_CONFIRMED',
    'RESERVATION_CONFIRMED',
  ];
  if (evidence.some((row) => successKinds.includes(row.kind) && row.verified)) {
    return 'FULL';
  }
  return 'PENDING';
}