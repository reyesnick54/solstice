import { isExpired, type Clock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamBundleId } from '../ids.ts';
import {
  acceptIngressAtomic,
  assertEnvelopeDigestFormat,
  durableContentHash,
  selectIngressAcceptStores,
  type BundleStore,
  type ReyBeamDurableStores,
} from '../durable/relational/index.ts';
import type { ReyBeamBundleQueueRecord } from '../durable/relational/records.ts';
import { asReyBeamIngressId, type ReyBeamLocalNodeId } from '../durable/relational/records.ts';

export type ReyBeamTransportPathState = 'available' | 'partitioned';

export type EnqueueBundleWhenNoPathInput = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  readonly bundleId: ReyBeamBundleId;
  readonly originIdentity: string;
  readonly objectId: string;
  readonly envelopeDigest: string;
  readonly envelopeCanonical: string;
  readonly applicationDeadline: UtcInstant;
  readonly transportLifetimeDeadline: UtcInstant;
  readonly now: UtcInstant;
}>;

export type EnqueueBundleWhenNoPathOutcome =
  | Readonly<{ readonly kind: 'ignored_path_available' }>
  | Readonly<{ readonly kind: 'rejected_already_expired' }>
  | Readonly<{ readonly kind: 'queued' }>
  | Readonly<{ readonly kind: 'already_queued' }>;

export type ForwardBundleDeliveryOutcome =
  | Readonly<{ readonly kind: 'delivered' }>
  | Readonly<{ readonly kind: 'peer_duplicate' }>;

export type ForwardQueuedBundlesOnContactResult = Readonly<{
  readonly forwarded: readonly ReyBeamBundleId[];
  readonly expired_dropped: readonly ReyBeamBundleId[];
  readonly duplicate_at_peer: readonly ReyBeamBundleId[];
}>;

export function isBundleTransportExpired(clock: Clock, bundle: ReyBeamBundleQueueRecord): boolean {
  return (
    isExpired(bundle.applicationDeadline, clock.now()) ||
    isExpired(bundle.transportLifetimeDeadline, clock.now())
  );
}

function emptyForwardResult(): ForwardQueuedBundlesOnContactResult {
  return Object.freeze({
    forwarded: Object.freeze([]),
    expired_dropped: Object.freeze([]),
    duplicate_at_peer: Object.freeze([]),
  });
}

/**
 * Queues an authenticated envelope for delay-tolerant forwarding when the node
 * has no live path. Never alters {@link envelopeDigest} or canonical bytes.
 */
export async function enqueueBundleWhenNoPath(
  bundleStore: BundleStore,
  path: ReyBeamTransportPathState,
  input: EnqueueBundleWhenNoPathInput,
  clock: Clock,
): Promise<EnqueueBundleWhenNoPathOutcome> {
  if (path === 'available') {
    return { kind: 'ignored_path_available' };
  }

  assertEnvelopeDigestFormat(input.envelopeDigest);
  const provisional: ReyBeamBundleQueueRecord = Object.freeze({
    localNodeId: input.localNodeId,
    bundleId: input.bundleId,
    originIdentity: input.originIdentity,
    objectId: input.objectId,
    envelopeDigest: input.envelopeDigest,
    envelopeCanonical: input.envelopeCanonical,
    contentHash: durableContentHash(input.envelopeCanonical),
    applicationDeadline: input.applicationDeadline,
    transportLifetimeDeadline: input.transportLifetimeDeadline,
    queueState: 'QUEUED',
    queuedAt: input.now,
    forwardedAt: null,
  });

  if (isBundleTransportExpired(clock, provisional)) {
    return { kind: 'rejected_already_expired' };
  }

  const admission = await bundleStore.enqueue(provisional);
  return admission === 'enqueued' ? { kind: 'queued' } : { kind: 'already_queued' };
}

/**
 * On the next contact after a partition, forwards queued bundles whose lifetime
 * has not expired. Expired rows are dropped locally and never passed to {@link deliver}.
 */
export async function forwardQueuedBundlesOnContact(
  bundleStore: BundleStore,
  clock: Clock,
  input: Readonly<{
    readonly localNodeId: ReyBeamLocalNodeId;
    readonly now: UtcInstant;
    readonly deliver: (
      bundle: ReyBeamBundleQueueRecord,
    ) => Promise<ForwardBundleDeliveryOutcome>;
  }>,
): Promise<ForwardQueuedBundlesOnContactResult> {
  const queued = await bundleStore.listQueued(input.localNodeId);
  if (queued.length === 0) {
    return emptyForwardResult();
  }

  const forwarded: ReyBeamBundleId[] = [];
  const expiredDropped: ReyBeamBundleId[] = [];
  const duplicateAtPeer: ReyBeamBundleId[] = [];

  for (const bundle of queued) {
    if (isBundleTransportExpired(clock, bundle)) {
      await bundleStore.markState(bundle.localNodeId, bundle.bundleId, 'EXPIRED_DROPPED', {
        forwardedAt: null,
      });
      expiredDropped.push(bundle.bundleId);
      continue;
    }

    const outcome = await input.deliver(bundle);
    if (outcome.kind === 'peer_duplicate') {
      await bundleStore.markState(bundle.localNodeId, bundle.bundleId, 'FORWARDED', {
        forwardedAt: input.now,
      });
      duplicateAtPeer.push(bundle.bundleId);
      continue;
    }

    await bundleStore.markState(bundle.localNodeId, bundle.bundleId, 'FORWARDED', {
      forwardedAt: input.now,
    });
    forwarded.push(bundle.bundleId);
  }

  return Object.freeze({
    forwarded: Object.freeze(forwarded),
    expired_dropped: Object.freeze(expiredDropped),
    duplicate_at_peer: Object.freeze(duplicateAtPeer),
  });
}

export type DeliverBundleToPeerIngressInput = Readonly<{
  readonly peerStores: ReyBeamDurableStores;
  readonly peerLocalNodeId: ReyBeamLocalNodeId;
  readonly ingressId: string;
  readonly bundle: ReyBeamBundleQueueRecord;
  readonly now: UtcInstant;
}>;

export type DeliverBundleToPeerIngressOutcome =
  | Readonly<{ readonly kind: 'accepted' }>
  | Readonly<{ readonly kind: 'duplicate' }>
  | Readonly<{ readonly kind: 'quarantined' }>;

/**
 * Applies Wave 1 ingress accept + dedup at the peer. A duplicate contact never
 * creates a second inbox row for the same object identity and envelope digest.
 */
export async function deliverBundleToPeerIngress(
  input: DeliverBundleToPeerIngressInput,
): Promise<DeliverBundleToPeerIngressOutcome> {
  const ingress = selectIngressAcceptStores(input.peerStores);
  const result = await acceptIngressAtomic(ingress, {
    localNodeId: input.peerLocalNodeId,
    ingressId: asReyBeamIngressId(input.ingressId),
    originIdentity: input.bundle.originIdentity,
    objectId: input.bundle.objectId,
    envelopeDigest: input.bundle.envelopeDigest,
    envelopeCanonical: input.bundle.envelopeCanonical,
    now: input.now,
  });

  if (result.kind === 'accepted') {
    return { kind: 'accepted' };
  }
  if (result.kind === 'duplicate') {
    return { kind: 'duplicate' };
  }
  return { kind: 'quarantined' };
}