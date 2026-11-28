/**
 * Payment Status Normalization Engine for ISO 20022 and provider-specific codes.
 * Acceptance / acknowledgement is never settlement finality.
 */

import type { PaymentLifecycleStatus } from '../platform/lifecycle.ts';
import type { NormalizedPaymentStatus } from '../production-adapters/types.ts';

export const ISO20022_TX_STATUS_GROUPS = {
  ACCEPTANCE_ACK: ['ACCP', 'ACWC', 'ACTC', 'ACSP', 'PART', 'PDNG', 'RCVD', 'ACPT'],
  SETTLEMENT_FINAL: ['ACSC', 'ACCC', 'SETTLED', 'BOOK'],
  REJECTED: ['RJCT', 'CANC', 'CNCL'],
  RETURNED: ['RETN', 'RETURNED'],
} as const;

export type IsoStatusNormalization = {
  readonly rawStatus: string;
  readonly normalized: NormalizedPaymentStatus;
  readonly lifecycle: PaymentLifecycleStatus;
  readonly isSettlementFinality: boolean;
  readonly isAcceptanceOnly: boolean;
  readonly requiresReconciliation: boolean;
};

const ACCEPTANCE = new Set(ISO20022_TX_STATUS_GROUPS.ACCEPTANCE_ACK);
const FINAL = new Set(ISO20022_TX_STATUS_GROUPS.SETTLEMENT_FINAL);
const REJECTED = new Set(ISO20022_TX_STATUS_GROUPS.REJECTED);
const RETURNED = new Set(ISO20022_TX_STATUS_GROUPS.RETURNED);

export function normalizeIso20022PaymentStatus(rawStatus: string): IsoStatusNormalization {
  const key = rawStatus.trim().toUpperCase();
  if (FINAL.has(key)) {
    return freezeIsoStatus(rawStatus, 'SETTLED', 'SETTLED', true, false, false);
  }
  if (REJECTED.has(key)) {
    return freezeIsoStatus(rawStatus, 'REJECTED', 'FAILED', false, false, false);
  }
  if (RETURNED.has(key)) {
    return freezeIsoStatus(rawStatus, 'RETURNED', 'RETURNED', false, false, true);
  }
  if (ACCEPTANCE.has(key)) {
    return freezeIsoStatus(rawStatus, 'ACCEPTED', 'SUBMITTED', false, true, false);
  }
  return freezeIsoStatus(rawStatus, 'REQUIRES_RECONCILIATION', 'PROCESSING', false, false, true);
}

export function normalizeProviderOrIsoStatus(rawStatus: string): IsoStatusNormalization {
  const iso = normalizeIso20022PaymentStatus(rawStatus);
  if (iso.normalized !== 'REQUIRES_RECONCILIATION') {
    return iso;
  }
  const key = rawStatus.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (key === 'PENDING' || key === 'IN_PROGRESS' || key === 'PROCESSING') {
    return freezeIsoStatus(rawStatus, 'PROCESSING', 'PROCESSING', false, false, false);
  }
  if (key === 'ACKNOWLEDGED' || key === 'ACCEPTED') {
    return freezeIsoStatus(rawStatus, 'ACCEPTED', 'SUBMITTED', false, true, false);
  }
  return iso;
}

function freezeIsoStatus(
  rawStatus: string,
  normalized: NormalizedPaymentStatus,
  lifecycle: PaymentLifecycleStatus,
  isSettlementFinality: boolean,
  isAcceptanceOnly: boolean,
  requiresReconciliation: boolean,
): IsoStatusNormalization {
  if (isAcceptanceOnly && isSettlementFinality) {
    throw new Error('acceptance cannot coincide with settlement finality');
  }
  return Object.freeze({
    rawStatus,
    normalized,
    lifecycle,
    isSettlementFinality,
    isAcceptanceOnly,
    requiresReconciliation,
  });
}