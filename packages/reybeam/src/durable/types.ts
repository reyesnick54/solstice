import type { UtcInstant } from '@solstice/domain';

import type { ApplicationObjectIdentity, ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { TransportAttempt } from '../transport/transport-attempt.ts';

/** Durable inbox admission record (Wave 1). Not a ledger posting. */
export type ReyBeamInboxRecord = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly identity: ApplicationObjectIdentity;
  readonly admitted_at: UtcInstant;
  readonly lifetime_deadline: UtcInstant;
}>;

export type ReyBeamObjectLifecycle =
  | 'admitted'
  | 'applied'
  | 'tombstoned'
  | 'conflict'
  | 'expired';

export type ReyBeamObjectDurableState = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly lifecycle: ReyBeamObjectLifecycle;
  readonly apply_count: number;
  readonly inbox: ReyBeamInboxRecord | null;
  readonly receipt_ids: readonly string[];
  readonly conflict_digest: string | null;
  readonly latest_transport: TransportAttempt | null;
}>;

export type ReyBeamDurableSnapshot = Readonly<{
  readonly sequence: number;
  readonly objects_by_id: ReadonlyMap<ReyBeamObjectId, ReyBeamObjectDurableState>;
  readonly receipts_by_id: ReadonlyMap<string, ScopedReceipt>;
  readonly inbox_by_object_key: ReadonlyMap<ReyBeamObjectKey, ReyBeamInboxRecord>;
}>;

export type ReyBeamDurableCrashPhase =
  | 'NONE'
  | 'BEFORE_COMMIT'
  | 'AFTER_COMMIT';

export type ReyBeamAdmitInboxInput = Readonly<{
  readonly object: ImmutableApplicationObject;
  readonly admitted_at: UtcInstant;
}>;

export type ReyBeamDurableMutation =
  | Readonly<{ readonly kind: 'ADMIT_INBOX'; readonly input: ReyBeamAdmitInboxInput }>
  | Readonly<{ readonly kind: 'STORE_RECEIPT'; readonly receipt: ScopedReceipt }>
  | Readonly<{ readonly kind: 'APPLY_OBJECT'; readonly object_id: ReyBeamObjectId; readonly at: UtcInstant }>
  | Readonly<{ readonly kind: 'TOMBSTONE'; readonly object_id: ReyBeamObjectId; readonly at: UtcInstant }>
  | Readonly<{ readonly kind: 'BIND_TRANSPORT'; readonly attempt: TransportAttempt }>
  | Readonly<{ readonly kind: 'OBSERVE_TRANSIT'; readonly object_id: ReyBeamObjectId; readonly attempt: TransportAttempt }>;

export const EMPTY_REYBEAM_DURABLE_SNAPSHOT: ReyBeamDurableSnapshot = Object.freeze({
  sequence: 0,
  objects_by_id: new Map(),
  receipts_by_id: new Map(),
  inbox_by_object_key: new Map(),
});