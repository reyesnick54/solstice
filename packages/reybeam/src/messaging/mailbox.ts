import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import type { ReyBeamIngressId } from '../durable/relational/records.ts';
import { asReyBeamIngressId } from '../durable/relational/records.ts';
import type { ReyBeamLocalNodeId } from '../durable/relational/records.ts';
import { InMemoryReyBeamInboxStore } from '../durable/relational/memory-stores.ts';
import type { InboxStore } from '../durable/relational/ports.ts';
import { assertEnvelopeDigestFormat, durableContentHash } from '../durable/relational/integrity.ts';
import { sha256Hex } from '@solstice/security';
import type { ReyBeamMoneyRequestMessage } from './types.ts';

export type ReyBeamMailboxDelivery = Readonly<{
  readonly ingress_id: ReyBeamIngressId;
  readonly received_at: UtcInstant;
}>;

export class ReyBeamMessagingMailbox {
  readonly #localNodeId: ReyBeamLocalNodeId;
  readonly #inbox: InboxStore;

  constructor(localNodeId: ReyBeamLocalNodeId, inbox: InboxStore = new InMemoryReyBeamInboxStore()) {
    this.#localNodeId = localNodeId;
    this.#inbox = inbox;
  }

  async admitMoneyRequest(request: ReyBeamMoneyRequestMessage, receivedAt: UtcInstant): Promise<ReyBeamMailboxDelivery> {
    const ingressId = asReyBeamIngressId(`ingress:${request.request_id}`);
    const envelopeCanonical = JSON.stringify({
      request_id: request.request_id,
      beam_id: request.wire_frame.beamIdHex,
      sealed_payload_b64: request.sealed_payload_b64,
    });
    const contentHash = durableContentHash(envelopeCanonical);
    const envelopeDigest = sha256Hex(envelopeCanonical);
    assertEnvelopeDigestFormat(envelopeDigest);
    await this.#inbox.insert(Object.freeze({
      localNodeId: this.#localNodeId,
      ingressId,
      originIdentity: request.requestor_identity_ref,
      objectId: request.request_id,
      envelopeDigest,
      envelopeCanonical,
      contentHash,
      status: 'ACCEPTED',
      firstSeenAt: receivedAt,
      completedAt: null,
      attemptCount: 1,
      lastErrorCode: null,
      lastErrorSafe: null,
    }));
    return Object.freeze({ ingress_id: ingressId, received_at: receivedAt });
  }

  async completeIngress(ingressId: ReyBeamIngressId, completedAt: UtcInstant): Promise<void> {
    await this.#inbox.markCompleted(this.#localNodeId, ingressId, completedAt);
  }

  async listOpenIngress(): Promise<readonly string[]> {
    const rows = await this.#inbox.list(this.#localNodeId, 'ACCEPTED');
    return Object.freeze(rows.map((row) => row.objectId));
  }
}

export function parseUtcInstant(value: string): UtcInstant {
  return asUtcInstant(value);
}