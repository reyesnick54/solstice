import type { UtcInstant } from '@solstice/domain';
import { type Clock, isExpired } from '@solstice/config';

import {
  ReyBeamDedupDigestConflictError,
  commitObjectProcessed,
  createInMemoryReyBeamDedupStore,
  evaluateObjectDelivery,
  tombstoneObjectKey,
  type ReyBeamDedupIdentity,
  type ReyBeamDedupStore,
} from '../durable/dedup.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectKey,
  type ReyBeamEnvelopeDigest,
  type ReyBeamObjectKey,
} from '../ids.ts';
import type { ReyBeamApplicationObject } from '../object/reybeam-object.ts';

export type ReyBeamMailboxDirection = 'inbound' | 'outbound';

export type ReyBeamMailboxMessageRecord = Readonly<{
  readonly direction: ReyBeamMailboxDirection;
  readonly object: ReyBeamApplicationObject;
  readonly stored_at: UtcInstant;
}>;

export type ReyBeamMailboxDeliveryOutcome =
  | Readonly<{ readonly kind: 'stored'; readonly direction: ReyBeamMailboxDirection }>
  | Readonly<{ readonly kind: 'duplicate' }>
  | Readonly<{ readonly kind: 'dropped_expired' }>;

export type ReyBeamMailboxDeliveryPlan =
  | Readonly<{ readonly kind: 'admit' }>
  | Readonly<{ readonly kind: 'duplicate' }>
  | Readonly<{ readonly kind: 'dropped_expired' }>
  | Readonly<{ readonly kind: 'digest_conflict'; readonly existing_digest: ReyBeamEnvelopeDigest }>;

export type DeliverToIdentityMailboxInput = Readonly<{
  readonly identity_ref: string;
  readonly direction: ReyBeamMailboxDirection;
  readonly object: ReyBeamApplicationObject;
  readonly clock: Clock;
  readonly delivered_at: UtcInstant;
}>;

/** Per-identity mailbox durable view (Wave 4 messaging). Not a ledger posting. */
export type ReyBeamIdentityMailbox = Readonly<{
  readonly identity_ref: string;
  readonly dedup: ReyBeamDedupStore;
  readonly inbound: readonly ReyBeamMailboxMessageRecord[];
  readonly outbound: readonly ReyBeamMailboxMessageRecord[];
}>;

export type MutableReyBeamIdentityMailbox = {
  identity_ref: string;
  dedup: ReyBeamDedupStore;
  inbound: ReyBeamMailboxMessageRecord[];
  outbound: ReyBeamMailboxMessageRecord[];
};

export function mailboxObjectKeyFromApplication(object: ReyBeamApplicationObject): ReyBeamObjectKey {
  const identityRef = object.originIdentity.identityRef.trim();
  const objectId = object.objectId.trim();
  if (!identityRef || !objectId) {
    throw new TypeError('mailbox object requires origin identity_ref and object_id');
  }
  return asReyBeamObjectKey(`origin:${identityRef}|obj:${objectId}`);
}

export function mailboxEnvelopeDigestFromApplication(object: ReyBeamApplicationObject): ReyBeamEnvelopeDigest {
  const digest = object.applicationAuthentication.authenticationDigest.trim();
  if (!digest) {
    throw new TypeError('mailbox object requires application_authentication.authentication_digest');
  }
  return asReyBeamEnvelopeDigest(digest);
}

export function dedupIdentityFromMailboxObject(object: ReyBeamApplicationObject): ReyBeamDedupIdentity {
  return Object.freeze({
    object_key: mailboxObjectKeyFromApplication(object),
    envelope_digest: mailboxEnvelopeDigestFromApplication(object),
  });
}

export function mailboxApplicationDeadline(object: ReyBeamApplicationObject): UtcInstant | null {
  return object.originalLifetime.expiresAt;
}

export function isMailboxMessageExpired(clock: Clock, object: ReyBeamApplicationObject): boolean {
  const deadline = mailboxApplicationDeadline(object);
  if (deadline === null) {
    return false;
  }
  return isExpired(deadline, clock.now());
}

export function planMailboxDelivery(
  dedup: ReyBeamDedupStore,
  clock: Clock,
  object: ReyBeamApplicationObject,
  at: UtcInstant,
): ReyBeamMailboxDeliveryPlan {
  const identity = dedupIdentityFromMailboxObject(object);

  if (isMailboxMessageExpired(clock, object)) {
    tombstoneObjectKey(dedup, {
      object_key: identity.object_key,
      envelope_digest: identity.envelope_digest,
      reason: 'expired',
      tombstoned_at: at,
    });
    return { kind: 'dropped_expired' };
  }

  const admission = evaluateObjectDelivery(dedup, identity);
  if (admission.outcome === 'tombstoned') {
    return { kind: 'duplicate' };
  }
  if (admission.outcome === 'duplicate') {
    return { kind: 'duplicate' };
  }
  if (admission.outcome === 'digest_conflict') {
    return Object.freeze({
      kind: 'digest_conflict',
      existing_digest: admission.existing_digest,
    });
  }
  return { kind: 'admit' };
}

export function canonicalMailboxObjectJson(object: ReyBeamApplicationObject): string {
  const wire: Record<string, unknown> = {
    admission_capability: {
      capability_id: object.admissionCapability.capabilityId,
      status: object.admissionCapability.status,
    },
    application_authentication: {
      authentication_digest: object.applicationAuthentication.authenticationDigest,
      digest_algorithm: object.applicationAuthentication.digestAlgorithm,
      scheme: object.applicationAuthentication.scheme,
      verifier_ref: object.applicationAuthentication.verifierRef,
    },
    authorized_service_class: object.authorizedServiceClass,
    content_length: object.contentLength,
    conversation_id: object.conversationId,
    created_time: object.createdTime,
    mailbox_or_service: {
      mailbox_ref: object.mailboxOrService.mailboxRef,
      service_ref: object.mailboxOrService.serviceRef,
    },
    object_id: object.objectId,
    object_type: object.objectType,
    origin_identity: {
      device_ref: object.originIdentity.deviceRef,
      identity_ref: object.originIdentity.identityRef,
    },
    original_lifetime: {
      expires_at: object.originalLifetime.expiresAt,
      ttl_seconds: object.originalLifetime.ttlSeconds,
    },
    protection_profile: {
      content_encryption: object.protectionProfile.contentEncryption,
      profile_id: object.protectionProfile.profileId,
    },
    recipient_binding: {
      binding_kind: object.recipientBinding.bindingKind,
      target_ref: object.recipientBinding.targetRef,
    },
    sealed_payload: object.sealedPayload,
    sealed_payload_hash: object.sealedPayloadHash,
    time_quality: object.timeQuality,
    version: object.version,
  };
  if (object.parentObjectId !== null) {
    wire.parent_object_id = object.parentObjectId;
  }
  if (object.transactionId !== null) {
    wire.transaction_id = object.transactionId;
  }
  return stableStringify(wire);
}

function stableStringify(value: unknown): string {
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString());
  }
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

export function deliverToIdentityMailbox(
  mailbox: MutableReyBeamIdentityMailbox,
  input: DeliverToIdentityMailboxInput,
): ReyBeamMailboxDeliveryOutcome {
  if (mailbox.identity_ref !== input.identity_ref) {
    throw new TypeError('mailbox identity_ref does not match delivery input');
  }

  const plan = planMailboxDelivery(mailbox.dedup, input.clock, input.object, input.delivered_at);
  if (plan.kind === 'dropped_expired') {
    return { kind: 'dropped_expired' };
  }
  if (plan.kind === 'duplicate') {
    return { kind: 'duplicate' };
  }
  if (plan.kind === 'digest_conflict') {
    const identity = dedupIdentityFromMailboxObject(input.object);
    throw new ReyBeamDedupDigestConflictError(
      identity.object_key,
      identity.envelope_digest,
      plan.existing_digest,
    );
  }

  const identity = dedupIdentityFromMailboxObject(input.object);
  commitObjectProcessed(mailbox.dedup, identity, input.delivered_at);

  const record: ReyBeamMailboxMessageRecord = Object.freeze({
    direction: input.direction,
    object: input.object,
    stored_at: input.delivered_at,
  });

  if (input.direction === 'inbound') {
    mailbox.inbound.push(record);
  } else {
    mailbox.outbound.push(record);
  }

  return Object.freeze({ kind: 'stored', direction: input.direction });
}

export function listMailboxMessages(
  mailbox: ReyBeamIdentityMailbox,
  direction: ReyBeamMailboxDirection,
): readonly ReyBeamMailboxMessageRecord[] {
  return direction === 'inbound' ? mailbox.inbound : mailbox.outbound;
}

export function createMutableIdentityMailbox(identity_ref: string): MutableReyBeamIdentityMailbox {
  const trimmed = identity_ref.trim();
  if (!trimmed) {
    throw new TypeError('identity_ref is required');
  }
  return {
    identity_ref: trimmed,
    dedup: createInMemoryReyBeamDedupStore(),
    inbound: [],
    outbound: [],
  };
}