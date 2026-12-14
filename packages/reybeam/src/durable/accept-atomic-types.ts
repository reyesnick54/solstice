import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';
import type { ReyBeamObjectKey as CanonicalObjectKey } from '../object/types.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

/** Inbox commit row written by {@link acceptReyBeamObject} (port-level accept). */
export type ReyBeamAcceptInboxCommit = {
  readonly inbox_record_id: string;
  readonly local_device_id: string;
  readonly object_key: CanonicalObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly accepted_at: UtcInstant;
  readonly disposition: 'COMMITTED';
};

export type ReyBeamAcceptDedupEntry = {
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly object_key: CanonicalObjectKey;
  readonly inbox_record_id: string;
  readonly committed_at: UtcInstant;
};

export type ReyBeamAcceptPendingReceipt = {
  readonly pending_receipt_id: string;
  readonly inbox_record_id: string;
  readonly object_key: ReyBeamObjectKey;
  readonly receipt: ScopedReceipt;
  readonly pending_since: UtcInstant;
};