import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamBundleId } from '../../ids.ts';

/** Local device node partition for offline durable state (not a ledger account). */
export type ReyBeamLocalNodeId = string & { readonly __reybeamLocalNodeId: unique symbol };

export function asReyBeamLocalNodeId(value: string): ReyBeamLocalNodeId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeam local node id is required');
  }
  return trimmed as ReyBeamLocalNodeId;
}

export type ReyBeamIngressId = string & { readonly __reybeamIngressId: unique symbol };

export function asReyBeamIngressId(value: string): ReyBeamIngressId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeam ingress id is required');
  }
  return trimmed as ReyBeamIngressId;
}

export type ReyBeamEgressId = string & { readonly __reybeamEgressId: unique symbol };

export function asReyBeamEgressId(value: string): ReyBeamEgressId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeam egress id is required');
  }
  return trimmed as ReyBeamEgressId;
}

export type ReyBeamQuarantineId = string & { readonly __reybeamQuarantineId: unique symbol };

export function asReyBeamQuarantineId(value: string): ReyBeamQuarantineId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('ReyBeam quarantine id is required');
  }
  return trimmed as ReyBeamQuarantineId;
}

export const REYBEAM_INBOX_STATUSES = ['ACCEPTED', 'PROCESSING', 'COMPLETED', 'QUARANTINED'] as const;
export type ReyBeamInboxStatus = (typeof REYBEAM_INBOX_STATUSES)[number];

export const REYBEAM_OUTBOX_DELIVERY_STATES = ['PENDING', 'CLAIMED', 'DELIVERED', 'DEAD_LETTER'] as const;
export type ReyBeamOutboxDeliveryState = (typeof REYBEAM_OUTBOX_DELIVERY_STATES)[number];

export const REYBEAM_BUNDLE_QUEUE_STATES = ['QUEUED', 'FORWARDED', 'EXPIRED_DROPPED'] as const;
export type ReyBeamBundleQueueState = (typeof REYBEAM_BUNDLE_QUEUE_STATES)[number];

export const REYBEAM_QUARANTINE_REASON_CODES = [
  'ENVELOPE_DIGEST_CONFLICT',
  'INTEGRITY_FAILURE',
  'SCHEMA_INVALID',
  'DUPLICATE_INGRESS',
] as const;
export type ReyBeamQuarantineReasonCode = (typeof REYBEAM_QUARANTINE_REASON_CODES)[number];

export type ReyBeamRelationalInboxRecord = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly ingressId: ReyBeamIngressId;
  readonly originIdentity: string;
  readonly objectId: string;
  readonly envelopeDigest: string;
  readonly envelopeCanonical: string;
  readonly contentHash: string;
  readonly status: ReyBeamInboxStatus;
  readonly firstSeenAt: UtcInstant;
  readonly completedAt: UtcInstant | null;
  readonly attemptCount: number;
  readonly lastErrorCode: string | null;
  readonly lastErrorSafe: string | null;
}>;

export type ReyBeamBundleQueueRecord = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly bundleId: ReyBeamBundleId;
  readonly originIdentity: string;
  readonly objectId: string;
  readonly envelopeDigest: string;
  readonly envelopeCanonical: string;
  readonly contentHash: string;
  readonly applicationDeadline: UtcInstant;
  readonly transportLifetimeDeadline: UtcInstant;
  readonly queueState: ReyBeamBundleQueueState;
  readonly queuedAt: UtcInstant;
  readonly forwardedAt: UtcInstant | null;
}>;

export type ReyBeamOutboxRecord = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly egressId: ReyBeamEgressId;
  readonly beamIdHex: string;
  readonly frameCanonical: string;
  readonly contentHash: string;
  readonly deliveryState: ReyBeamOutboxDeliveryState;
  readonly attemptCount: number;
  readonly nextAttemptAt: UtcInstant;
  readonly lastAttemptAt: UtcInstant | null;
  readonly lockedBy: string | null;
  readonly lockedAt: UtcInstant | null;
  readonly deliveredAt: UtcInstant | null;
  readonly createdAt: UtcInstant;
}>;

export type ReyBeamDedupRecord = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly originIdentity: string;
  readonly objectId: string;
  readonly envelopeDigest: string;
  readonly firstAcceptedIngressId: ReyBeamIngressId;
  readonly acceptedAt: UtcInstant;
}>;

export type ReyBeamPendingReceiptRecord = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly receiptId: string;
  readonly objectKey: string;
  readonly envelopeDigest: string;
  readonly receiptCanonical: string;
  readonly contentHash: string;
  readonly issuerIdentity: string;
  readonly authorizedScope: string;
  readonly observationTime: UtcInstant;
  readonly pendingSince: UtcInstant;
}>;

export type ReyBeamQuarantineRecord = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly quarantineId: ReyBeamQuarantineId;
  readonly reasonCode: ReyBeamQuarantineReasonCode;
  readonly reasonSafe: string;
  readonly originIdentity: string | null;
  readonly objectId: string | null;
  readonly envelopeDigest: string | null;
  readonly ingressId: ReyBeamIngressId | null;
  readonly payloadHash: string | null;
  readonly quarantinedAt: UtcInstant;
  readonly retryable: boolean;
}>;

export type ReyBeamIngressAcceptInput = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly ingressId: ReyBeamIngressId;
  readonly originIdentity: string;
  readonly objectId: string;
  readonly envelopeDigest: string;
  readonly envelopeCanonical: string;
  readonly now: UtcInstant;
}>;

export type ReyBeamIngressAcceptOutcome =
  | { readonly kind: 'accepted'; readonly ingressId: ReyBeamIngressId }
  | { readonly kind: 'duplicate'; readonly firstIngressId: ReyBeamIngressId }
  | {
      readonly kind: 'quarantined';
      readonly quarantineId: ReyBeamQuarantineId;
      readonly reasonCode: ReyBeamQuarantineReasonCode;
    };