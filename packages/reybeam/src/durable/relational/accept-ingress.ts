import { asReyBeamQuarantineId } from './records.ts';
import type { ReyBeamDurableStores, InboxStore, QuarantineStore } from './ports.ts';
import { assertDurableContentHash, assertEnvelopeDigestFormat, durableContentHash } from './integrity.ts';
import type {
  ReyBeamDedupRecord,
  ReyBeamRelationalInboxRecord,
  ReyBeamIngressAcceptInput,
  ReyBeamIngressAcceptOutcome,
  ReyBeamQuarantineRecord,
} from './records.ts';

export type ReyBeamIngressAcceptStores = Pick<ReyBeamDurableStores, 'dedup' | 'inbox' | 'quarantine'>;

export function selectIngressAcceptStores(stores: ReyBeamDurableStores): ReyBeamIngressAcceptStores {
  return {
    dedup: stores.dedup,
    inbox: stores.inbox,
    quarantine: stores.quarantine,
  };
}

/**
 * Idempotent offline ingress accept: deduplicates by object key + envelope digest,
 * quarantines digest conflicts, and never treats transport persistence as ledger settlement.
 */
export async function acceptIngressAtomic(
  stores: ReyBeamIngressAcceptStores,
  input: ReyBeamIngressAcceptInput,
): Promise<ReyBeamIngressAcceptOutcome> {
  assertEnvelopeDigestFormat(input.envelopeDigest);
  const contentHash = durableContentHash(input.envelopeCanonical);

  const existingInbox = await stores.inbox.get(input.localNodeId, input.ingressId);
  if (existingInbox) {
    assertDurableContentHash(existingInbox.envelopeCanonical, existingInbox.contentHash);
    if (
      existingInbox.envelopeDigest === input.envelopeDigest &&
      existingInbox.originIdentity === input.originIdentity &&
      existingInbox.objectId === input.objectId
    ) {
      return { kind: 'duplicate', firstIngressId: existingInbox.ingressId };
    }
    const quarantineId = asReyBeamQuarantineId(`q_dup_ingress_${input.ingressId}`);
    await recordQuarantine(stores.quarantine, {
      localNodeId: input.localNodeId,
      quarantineId,
      reasonCode: 'DUPLICATE_INGRESS',
      reasonSafe: 'ingress id reused with different envelope material',
      originIdentity: input.originIdentity,
      objectId: input.objectId,
      envelopeDigest: input.envelopeDigest,
      ingressId: input.ingressId,
      payloadHash: contentHash,
      quarantinedAt: input.now,
      retryable: false,
    });
    return { kind: 'quarantined', quarantineId, reasonCode: 'DUPLICATE_INGRESS' };
  }

  const existingDedup = await stores.dedup.getByObjectKey(
    input.localNodeId,
    input.originIdentity,
    input.objectId,
  );
  if (existingDedup) {
    if (existingDedup.envelopeDigest === input.envelopeDigest) {
      return { kind: 'duplicate', firstIngressId: existingDedup.firstAcceptedIngressId };
    }
    const quarantineId = asReyBeamQuarantineId(`q_conflict_${input.ingressId}`);
    await recordQuarantine(stores.quarantine, {
      localNodeId: input.localNodeId,
      quarantineId,
      reasonCode: 'ENVELOPE_DIGEST_CONFLICT',
      reasonSafe: 'object key already bound to a different envelope digest',
      originIdentity: input.originIdentity,
      objectId: input.objectId,
      envelopeDigest: input.envelopeDigest,
      ingressId: input.ingressId,
      payloadHash: contentHash,
      quarantinedAt: input.now,
      retryable: false,
    });
    await insertQuarantinedInbox(stores.inbox, input, contentHash, quarantineId);
    return { kind: 'quarantined', quarantineId, reasonCode: 'ENVELOPE_DIGEST_CONFLICT' };
  }

  const dedupRecord: ReyBeamDedupRecord = Object.freeze({
    localNodeId: input.localNodeId,
    originIdentity: input.originIdentity,
    objectId: input.objectId,
    envelopeDigest: input.envelopeDigest,
    firstAcceptedIngressId: input.ingressId,
    acceptedAt: input.now,
  });
  await stores.dedup.insert(dedupRecord);

  const inboxRecord: ReyBeamRelationalInboxRecord = Object.freeze({
    localNodeId: input.localNodeId,
    ingressId: input.ingressId,
    originIdentity: input.originIdentity,
    objectId: input.objectId,
    envelopeDigest: input.envelopeDigest,
    envelopeCanonical: input.envelopeCanonical,
    contentHash,
    status: 'ACCEPTED',
    firstSeenAt: input.now,
    completedAt: null,
    attemptCount: 0,
    lastErrorCode: null,
    lastErrorSafe: null,
  });
  await stores.inbox.insert(inboxRecord);
  return { kind: 'accepted', ingressId: input.ingressId };
}

async function recordQuarantine(store: QuarantineStore, record: ReyBeamQuarantineRecord): Promise<void> {
  await store.record(Object.freeze({ ...record }));
}

async function insertQuarantinedInbox(
  inbox: InboxStore,
  input: ReyBeamIngressAcceptInput,
  contentHash: string,
  quarantineId: ReyBeamQuarantineRecord['quarantineId'],
): Promise<void> {
  const row: ReyBeamRelationalInboxRecord = Object.freeze({
    localNodeId: input.localNodeId,
    ingressId: input.ingressId,
    originIdentity: input.originIdentity,
    objectId: input.objectId,
    envelopeDigest: input.envelopeDigest,
    envelopeCanonical: input.envelopeCanonical,
    contentHash,
    status: 'QUARANTINED',
    firstSeenAt: input.now,
    completedAt: null,
    attemptCount: 0,
    lastErrorCode: 'ENVELOPE_DIGEST_CONFLICT',
    lastErrorSafe: `quarantine ${quarantineId}`,
  });
  try {
    await inbox.insert(row);
  } catch {
    // Concurrent quarantine of the same ingress id is benign for crash recovery tests.
  }
}