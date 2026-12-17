import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamDomain } from '../ids.ts';
import type { ReyBeamRelayMeshNodeId, ReyBeamRelayMeshPort } from '../transport/relay-mesh-port.ts';
import { createImmutableApplicationObject } from '../application/application-object.ts';
import type { ImmutableApplicationObject } from '../application/application-object.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import { Money } from '@solstice/money';
import { createRelayDelegation } from '../transport/relay-delegation.ts';
import type { ReyBeamRelayObjectFrame } from '../transport/relay-frame.ts';
import type { ReyBeamMoneyRequestMessage } from './types.ts';
import { ReyBeamMessagingConsentRegistry } from './consent.ts';
import { sealedPayloadHashFromB64 } from './sealed-payload.ts';

export type FederatedMessageDeliveryOutcome =
  | Readonly<{ readonly kind: 'delivered'; readonly to_node: ReyBeamRelayMeshNodeId }>
  | Readonly<{ readonly kind: 'queued'; readonly holder_node: ReyBeamRelayMeshNodeId; readonly reason: string }>
  | Readonly<{ readonly kind: 'refused'; readonly code: string; readonly message: string }>;

/**
 * Cross-cell federation delivers sealed money-request metadata via the Wave 3 relay mesh.
 * Only opaque digests and ciphertext travel; relays never read message content.
 */
export function deliverMoneyRequestFederated(input: {
  readonly mesh: ReyBeamRelayMeshPort;
  readonly consent: ReyBeamMessagingConsentRegistry;
  readonly from_node: ReyBeamRelayMeshNodeId;
  readonly target_domain: ReyBeamDomain;
  readonly recipient_identity_ref: string;
  readonly delivery_partition: string;
  readonly request: ReyBeamMoneyRequestMessage;
  readonly now: UtcInstant;
  readonly allowed_partitions?: readonly string[];
}): FederatedMessageDeliveryOutcome {
  const residency = input.consent.assertResidency({
    recipient_identity_ref: input.recipient_identity_ref,
    delivery_partition: input.delivery_partition,
  });
  if (!residency.ok) {
    return Object.freeze({
      kind: 'refused',
      code: residency.code,
      message: residency.message,
    });
  }

  const carrier = federatedRequestCarrierObject(input.request);
  const frame: ReyBeamRelayObjectFrame = Object.freeze({
    object: carrier,
    delegation: createRelayDelegation(
      input.allowed_partitions === undefined
        ? { max_hops: 4, issued_at: input.now }
        : { max_hops: 4, issued_at: input.now, allowed_partitions: input.allowed_partitions },
    ),
    origin_domain: input.mesh.getNode(input.from_node)!.domain,
    target_domain: input.target_domain,
    hops_consumed: 0,
  });

  const delivery = input.mesh.relayFrame(input.from_node, frame, input.now);
  if (delivery.kind === 'delivered') {
    return Object.freeze({ kind: 'delivered', to_node: delivery.to_node });
  }
  if (delivery.kind === 'queued') {
    return Object.freeze({
      kind: 'queued',
      holder_node: delivery.holder_node,
      reason: delivery.reason,
    });
  }
  if (delivery.kind === 'non_delivered' && delivery.reason === 'PARTITION_UNREACHABLE') {
    return Object.freeze({
      kind: 'queued',
      holder_node: input.from_node,
      reason: delivery.reason,
    });
  }
  return Object.freeze({
    kind: 'refused',
    code: 'FEDERATION_UNREACHABLE',
    message: delivery.reason,
  });
}

/** Minimal immutable carrier binding conversation + sealed request digest (no economic settlement). */
function federatedRequestCarrierObject(request: ReyBeamMoneyRequestMessage): ImmutableApplicationObject {
  const hash = sealedPayloadHashFromB64(request.sealed_payload_b64);
  const digest = hash.replace(/^sha256:/, '').padEnd(64, '0').slice(0, 64);
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId(`federated-request:${request.request_id}`),
    object_key: asReyBeamObjectKey(
      `federation:${request.requestor_identity_ref}|req:${request.request_id}`,
    ),
    envelope_digest: asReyBeamEnvelopeDigest(digest),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(0n, request.terms.amount.currency),
      memo: 'federated-money-request-carrier',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: request.payer_identity_ref,
      authority_digest: `req-auth:${request.request_id}`,
    }),
    lifetime_deadline: request.expires_at,
  });
}