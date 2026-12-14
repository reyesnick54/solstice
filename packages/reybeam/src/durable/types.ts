import type { UtcInstant } from '@solstice/domain';

import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { TransportAttempt } from '../transport/transport-attempt.ts';

/**
 * Durable ReyBeam object record. Wave 0 immutable application object identity
 * and economic binding; Wave 1 persists it without widening relay authority.
 */
export type ReyBeamObject = ImmutableApplicationObject;

export type ReyBeamEnvelopeIdentity = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
}>;

export type ReyBeamInboxEntry = Readonly<{
  readonly object: ReyBeamObject;
  readonly recorded_at: UtcInstant;
}>;

export type ReyBeamOutboxEntry = Readonly<{
  readonly object: ReyBeamObject;
  readonly transport_attempt: TransportAttempt | null;
  readonly enqueued_at: UtcInstant;
}>;

export type ReyBeamDedupRecord = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly first_seen_at: UtcInstant;
}>;

export type ReyBeamQuarantineReasonCode =
  | 'STRUCTURE_INVALID'
  | 'INTEGRITY_FAILURE'
  | 'DUPLICATE_ENVELOPE'
  | 'RECEIPT_INGEST_FAILURE'
  | 'TRANSPORT_FAILURE'
  | 'UNKNOWN';

export type ReyBeamQuarantineEntry = Readonly<{
  readonly quarantine_id: string;
  readonly object_key: string;
  readonly envelope_digest: string;
  readonly reason_code: ReyBeamQuarantineReasonCode;
  readonly detail: string;
  readonly retryable: boolean;
  readonly quarantined_at: UtcInstant;
  readonly object: ReyBeamObject | null;
  readonly receipt: ScopedReceipt | null;
  readonly transport_attempt: TransportAttempt | null;
}>;