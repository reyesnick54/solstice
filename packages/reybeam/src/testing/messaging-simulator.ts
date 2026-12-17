import { cborMap, encodeCanonicalCbor } from '../codec/cbor.ts';
import {
  EMPTY_MESSAGE_DELIVERY_STATE,
  markMessageDelivered,
  markMessageRead,
} from '../messaging/delivery-read.ts';
import {
  evaluateApprovedSenderConsent,
  createApprovedSenderRegistry,
  type ReyBeamApprovedSenderRegistry,
} from '../messaging/sender-consent.ts';
import { evaluateFederationResidency } from '../messaging/federation-residency.ts';
import { sealMessagingContentForSimulation } from '../messaging/envelope.ts';
import type {
  ReyBeamMessagingAdapterMetadata,
  ReyBeamMessagingDeliverOutcome,
  ReyBeamMessagingInboundRecord,
  ReyBeamMessagingOutbound,
  ReyBeamMessagingPort,
} from '../messaging/port.ts';
import type { ReyBeamObservedContentKind } from '../messaging/content-exposure.ts';
import type { ReyBeamSovereignCellId } from '../messaging/sovereign-cell.ts';
import { asReyBeamEnvelopeDigest } from '../ids.ts';

function digestFromBytes(bytes: Uint8Array): string {
  let hash = 2166136261;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619);
  }
  return hash.toString(16).padStart(8, '0');
}

export type ReyBeamMessagingSimulatorOptions = Readonly<{
  readonly adapter_id?: string;
  readonly recipient_home_cell?: ReyBeamSovereignCellId;
  readonly processing_cell?: ReyBeamSovereignCellId;
  readonly approved_senders?: readonly string[];
  readonly live_push_provider_reachable?: boolean;
  readonly live_network_reachable?: boolean;
}>;

export function createMessagingSimulator(
  options: ReyBeamMessagingSimulatorOptions = {},
): ReyBeamMessagingPort {
  const recipient_home_cell = options.recipient_home_cell ?? 'EU';
  const processing_cell = options.processing_cell ?? recipient_home_cell;
  const registry = createApprovedSenderRegistry(options.approved_senders ?? ['sender.alice']);

  const metadata: ReyBeamMessagingAdapterMetadata = Object.freeze({
    adapter_id: options.adapter_id ?? 'messaging-sim-conformance',
    kind: 'SIMULATION',
    simulation_only: true,
    live_push_provider_reachable: options.live_push_provider_reachable ?? false,
    live_network_reachable: options.live_network_reachable ?? false,
  });

  const inbox = new Map<string, ReyBeamMessagingInboundRecord>();
  const relayObservations: ReyBeamObservedContentKind[] = [];
  const globalPlaneObservations: ReyBeamObservedContentKind[] = [];

  const port: ReyBeamMessagingPort = Object.freeze({
    metadata,
    recipient_home_cell,
    processing_cell,
    async send(outbound: ReyBeamMessagingOutbound): Promise<ReyBeamMessagingDeliverOutcome> {
      const consent = evaluateApprovedSenderConsent(outbound.sender_ref, registry);
      if (consent.disposition === 'reject') {
        return Object.freeze({ ok: false, code: 'UNAPPROVED_SENDER' });
      }

      const residency = evaluateFederationResidency({
        recipient_home_cell,
        processing_cell,
        destination_plane: 'sovereign_cell_store',
      });
      if (residency.disposition === 'reject') {
        return Object.freeze({ ok: false, code: 'RESIDENCY_REJECTED' });
      }

      const ciphertext = sealMessagingContentForSimulation(outbound.plaintext_body);
      const envelope_digest = asReyBeamEnvelopeDigest(digestFromBytes(ciphertext));

      relayObservations.push('cose_encrypt0');
      globalPlaneObservations.push('digest_only');

      const delivered = markMessageDelivered(EMPTY_MESSAGE_DELIVERY_STATE, new Date().toISOString());
      if (!delivered.ok) {
        return Object.freeze({ ok: false, code: 'NOT_E2E_ENCRYPTED' });
      }

      const record: ReyBeamMessagingInboundRecord = Object.freeze({
        message_id: outbound.message_id,
        sender_ref: outbound.sender_ref,
        envelope_digest,
        content_ciphertext: ciphertext,
        kind: outbound.kind,
        delivery: delivered.state,
      });
      inbox.set(outbound.message_id, record);
      return Object.freeze({ ok: true, record });
    },
    async markRead(messageId: string, observedAt: string) {
      const row = inbox.get(messageId);
      if (!row) {
        return null;
      }
      const next = markMessageRead(row.delivery, observedAt);
      if (!next.ok) {
        return row.delivery;
      }
      const updated = Object.freeze({ ...row, delivery: next.state });
      inbox.set(messageId, updated);
      return next.state;
    },
    getRecord(messageId: string) {
      return inbox.get(messageId);
    },
    observedRelayContent() {
      return Object.freeze([...relayObservations]);
    },
    observedGlobalPlaneContent() {
      return Object.freeze([...globalPlaneObservations]);
    },
  });

  return port;
}

/** Builds a registry override for planted unapproved-sender conformance checks. */
export function emptyApprovedSenderRegistry(): ReyBeamApprovedSenderRegistry {
  return createApprovedSenderRegistry([]);
}

export function plaintextBytesForReleaseGateFixture(): Uint8Array {
  return Uint8Array.from(Buffer.from('planted-plaintext-violation', 'utf8'));
}

export function digestOnlyGlobalObservation(bytes: Uint8Array): {
  readonly site: 'global_plane';
  readonly bytes_observed: Uint8Array;
  readonly classified_as: 'digest_only';
} {
  return Object.freeze({
    site: 'global_plane',
    bytes_observed: encodeCanonicalCbor(cborMap({ digest: digestFromBytes(bytes) })),
    classified_as: 'digest_only',
  });
}