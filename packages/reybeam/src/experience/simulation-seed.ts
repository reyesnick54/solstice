import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import {
  REYBEAM_APPLICATION_OBJECT_TYPE,
  REYBEAM_APPLICATION_OBJECT_VERSION,
} from '../object/reybeam-object.ts';
import { parseReyBeamApplicationObject } from '../object/validate.ts';
import {
  createMutableIdentityMailbox,
  deliverToIdentityMailbox,
  type MutableReyBeamIdentityMailbox,
} from '../messaging/mailbox.ts';
import { emptyMessagingDeliveryState } from '../messaging/delivery-state.ts';
import { markMessageDelivered } from '../messaging/delivery-read.ts';
import { ReyBeamMessagingThreadStore } from '../messaging/threads.ts';
import { buildMoneyRequestMessage } from '../messaging/flow-request-money.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import { messagingScopedReceipt } from '../messaging/receipts.ts';
import type {
  ReyBeamDeliveryReceiptReadView,
  ReyBeamMoneyRequestInboxItemView,
  ReyBeamOfflineReserveWalletView,
} from './types.ts';
import { REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION } from './types.ts';

export type ReyBeamExperienceSimulationSeed = Readonly<{
  readonly identity_ref: string;
  readonly peer_identity_ref: string;
  readonly mailbox: MutableReyBeamIdentityMailbox;
  readonly threads: ReyBeamMessagingThreadStore;
  readonly wallet: ReyBeamOfflineReserveWalletView;
  readonly deliveryByObjectKey: ReadonlyMap<string, ReyBeamDeliveryReceiptReadView>;
  readonly moneyRequestInbox: readonly ReyBeamMoneyRequestInboxItemView[];
}>;

const NOW = asUtcInstant('2026-12-17T12:00:00.000Z');

function mailboxFixtureObject(input: {
  readonly object_id: string;
  readonly origin: string;
  readonly conversation_id: string;
  readonly digest: string;
}) {
  const sealedPayload = Buffer.from('reybeam-experience-read-fixture', 'utf8').toString('base64');
  const parsed = parseReyBeamApplicationObject({
    version: REYBEAM_APPLICATION_OBJECT_VERSION,
    object_type: REYBEAM_APPLICATION_OBJECT_TYPE,
    object_id: input.object_id,
    origin_identity: {
      identity_ref: input.origin,
      device_ref: 'device:sim-phone',
    },
    recipient_binding: {
      binding_kind: 'MAILBOX',
      target_ref: 'mailbox:sim-offline',
    },
    mailbox_or_service: {
      service_ref: 'service:reybeam-experience-sim',
      mailbox_ref: 'mailbox:sim-offline',
    },
    conversation_id: input.conversation_id,
    created_time: '2026-12-17T06:00:00Z',
    time_quality: 'UTC_SYNCHRONIZED',
    original_lifetime: {
      ttl_seconds: 86_400,
      expires_at: '2026-12-18T06:00:00Z',
    },
    content_length: Buffer.from(sealedPayload, 'base64').length,
    sealed_payload_hash: 'sha256:experience-read-fixture-hash',
    sealed_payload: sealedPayload,
    authorized_service_class: 'OFFLINE_MESSAGING',
    admission_capability: {
      capability_id: 'reybeam.offline-messaging',
      status: 'LICENSE_REQUIRED',
    },
    protection_profile: {
      profile_id: 'reybeam.wave0.sealed-opaque',
      content_encryption: 'SEALED_OPAQUE',
    },
    application_authentication: {
      scheme: 'HMAC_DIGEST',
      verifier_ref: 'verifier:device:sim-phone',
      digest_algorithm: 'SHA-256',
      authentication_digest: input.digest,
    },
  });
  if (!parsed.ok) {
    throw new Error(parsed.detail);
  }
  return parsed.object;
}

export function seedReyBeamExperienceSimulation(identityRef: string): ReyBeamExperienceSimulationSeed {
  const peer = identityRef.includes('alice') ? 'hin:bob.offline.v0' : 'hin:alice.offline.v0';
  const conversationId = 'conv:experience-sim-1';
  const clock = new FrozenClock(NOW);
  const mailbox = createMutableIdentityMailbox(identityRef);
  const inboundObject = mailboxFixtureObject({
    object_id: 'rbobj:experience:mailbox-in-1',
    origin: peer,
    conversation_id: conversationId,
    digest: 'digest:experience-mailbox-inbound',
  });
  deliverToIdentityMailbox(mailbox, {
    identity_ref: identityRef,
    direction: 'inbound',
    object: inboundObject,
    clock,
    delivered_at: NOW,
  });

  const amount = Money.fromMinorUnits(25_00n, 'USD');
  const request = buildMoneyRequestMessage({
    conversation_id: conversationId,
    request_id: 'req:experience-sim-1',
    requestor_identity_ref: peer,
    payer_identity_ref: identityRef,
    terms: Object.freeze({ amount, memo: 'offline lunch split' }),
    created_at: NOW,
    expires_at: asUtcInstant('2026-12-31T23:59:59.000Z'),
    sealing_secret: 'reybeam-experience-sim-seal',
  });

  const threads = new ReyBeamMessagingThreadStore();
  threads.recordMoneyRequest(request, NOW);

  const objectKey = `thread:${conversationId}|request:${request.request_id}`;
  const delivered = markMessageDelivered(emptyMessagingDeliveryState(), NOW);
  const receipts: readonly ScopedReceipt[] = Object.freeze([
    messagingScopedReceipt({
      receipt_id: 'rcpt:experience:delivered',
      object_key: objectKey,
      envelope_digest: request.wire_frame.beamIdHex,
      authorized_scope: 'RECIPIENT_STORED',
      issuer_identity: identityRef,
      issuer_kind: 'RECIPIENT',
      observation_time: NOW,
    }),
  ]);

  const deliveryView: ReyBeamDeliveryReceiptReadView = Object.freeze({
    contract_version: REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
    identity_ref: identityRef,
    object_key: objectKey,
    messaging_scope: delivered.ok ? 'delivered' : null,
    delivered_at: delivered.ok ? NOW : null,
    read_at: null,
    receipt_count: receipts.length,
    receipt_scopes: Object.freeze(receipts.map((row) => row.authorized_scope)),
    money_settles_on_messaging_path: false,
  });

  const wallet: ReyBeamOfflineReserveWalletView = Object.freeze({
    contract_version: REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
    identity_ref: identityRef,
    currency: 'USD',
    reserved_minor_units: '5000',
    spendable_offline_minor_units: '15000',
    pending_outbound_count: 1,
    simulation_only: true,
    live_capability_active: false,
    settles_on_read: false,
  });

  const inboxItem: ReyBeamMoneyRequestInboxItemView = Object.freeze({
    request_id: request.request_id,
    conversation_id: request.conversation_id,
    requestor_identity_ref: request.requestor_identity_ref,
    payer_identity_ref: request.payer_identity_ref,
    amount_minor_units: amount.minorUnits.toString(),
    currency: amount.currency,
    memo: request.terms.memo,
    expires_at: request.expires_at,
    ingress_status: 'ACCEPTED',
    received_at: NOW,
  });

  return Object.freeze({
    identity_ref: identityRef,
    peer_identity_ref: peer,
    mailbox,
    threads,
    wallet,
    deliveryByObjectKey: new Map([[objectKey, deliveryView]]),
    moneyRequestInbox: Object.freeze([inboxItem]),
  });
}

/** Canonical simulation identity for platform API contract tests. */
export const REYBEAM_EXPERIENCE_SIM_IDENTITY = 'hin:bob.offline.v0' as const;