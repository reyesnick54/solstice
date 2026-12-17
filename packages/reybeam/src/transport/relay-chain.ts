import type { UtcInstant } from '@solstice/domain';

import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { ReyBeamRelayMeshNodeId, ReyBeamRelayMeshPort } from './relay-mesh-port.ts';
import { fragmentRelayObject, reassembledRelayObject, beginFragmentReassembly, absorbRelayFragment } from './fragmentation.ts';
import { createRelayDelegation, type RelayDelegation } from './relay-delegation.ts';
import type { ReyBeamRelayObjectFrame } from './relay-frame.ts';
import type { ReyBeamDomain } from '../ids.ts';
import type { ReyBeamSettlementPort, ReyBeamOfflineSettlementResult } from './settlement-port.ts';

export type ReyBeamRelayPaymentInput = Readonly<{
  readonly sender_node: ReyBeamRelayMeshNodeId;
  readonly settlement_node: ReyBeamRelayMeshNodeId;
  /** Participating node domain that must receive the frame (typically the online settlement relay). */
  readonly delivery_domain: ReyBeamDomain;
  readonly object: ImmutableApplicationObject;
  readonly delegation: RelayDelegation;
  readonly sender_account_ref: string;
  readonly recipient_account_ref: string;
  readonly idempotency_key: string;
  readonly fragment_chunk_bytes?: number;
}>;

export type ReyBeamRelayPaymentOutcome = Readonly<{
  readonly delivery:
    | Readonly<{ readonly kind: 'settled'; readonly settlement: ReyBeamOfflineSettlementResult }>
    | Readonly<{ readonly kind: 'queued'; readonly holder_node: ReyBeamRelayMeshNodeId; readonly reason: string }>
    | Readonly<{ readonly kind: 'non_delivered'; readonly reason: string }>;
  readonly settlement_stamp: ScopedReceipt | null;
  readonly sender_stamp: ScopedReceipt | null;
  readonly recipient_stamp: ScopedReceipt | null;
}>;

export type ReyBeamRelayStampFactory = Readonly<{
  createSettledStamp: (input: {
    object_key: string;
    envelope_digest: string;
    evidence_ref: string;
    observation_time: UtcInstant;
  }) => ScopedReceipt;
}>;

/**
 * End-to-end offline relay payment orchestration: fragmentation, store-and-forward,
 * borrowed-link flush, and settlement through an injected Wave 2 port.
 */
export class ReyBeamRelayChain {
  readonly #mesh: ReyBeamRelayMeshPort;
  readonly #settlement: ReyBeamSettlementPort;
  readonly #stamps: ReyBeamRelayStampFactory;
  readonly #now: () => UtcInstant;

  constructor(options: {
    mesh: ReyBeamRelayMeshPort;
    settlement: ReyBeamSettlementPort;
    stamps: ReyBeamRelayStampFactory;
    now: () => UtcInstant;
  }) {
    this.#mesh = options.mesh;
    this.#settlement = options.settlement;
    this.#stamps = options.stamps;
    this.#now = options.now;
  }

  beamOfflinePayment(input: ReyBeamRelayPaymentInput): ReyBeamRelayPaymentOutcome {
    const fragments = fragmentRelayObject(input.object, input.fragment_chunk_bytes ?? 180);
    let reassembly = beginFragmentReassembly(fragments[0]!);
    for (let index = 1; index < fragments.length; index += 1) {
      const merged = absorbRelayFragment(reassembly, fragments[index]!);
      if ('kind' in merged) {
        return {
          delivery: { kind: 'non_delivered', reason: 'FRAGMENT_DIGEST_MISMATCH' },
          settlement_stamp: null,
          sender_stamp: null,
          recipient_stamp: null,
        };
      }
      reassembly = merged;
    }
    const object = reassembledRelayObject(reassembly);
    if ('kind' in object) {
      return {
        delivery: {
          kind: 'non_delivered',
          reason: object.kind === 'incomplete' ? 'FRAGMENT_INCOMPLETE' : 'FRAGMENT_DIGEST_MISMATCH',
        },
        settlement_stamp: null,
        sender_stamp: null,
        recipient_stamp: null,
      };
    }

    const frame: ReyBeamRelayObjectFrame = Object.freeze({
      object,
      delegation: input.delegation,
      origin_domain: this.#mesh.getNode(input.sender_node)!.domain,
      target_domain: input.delivery_domain,
      hops_consumed: 0,
    });

    const delivery = this.#mesh.relayFrame(input.sender_node, frame, this.#now());
    if (delivery.kind === 'queued') {
      return {
        delivery: { kind: 'queued', holder_node: delivery.holder_node, reason: delivery.reason },
        settlement_stamp: null,
        sender_stamp: null,
        recipient_stamp: null,
      };
    }
    if (delivery.kind === 'non_delivered') {
      return {
        delivery: { kind: 'non_delivered', reason: delivery.reason },
        settlement_stamp: null,
        sender_stamp: null,
        recipient_stamp: null,
      };
    }

    return this.#settleAtNode(input, delivery.frame);
  }

  flushBorrowedLinkAndSettle(
    offlineHolder: ReyBeamRelayMeshNodeId,
    onlineLender: ReyBeamRelayMeshNodeId,
    settlementNode: ReyBeamRelayMeshNodeId,
    accounts: Readonly<{
      sender_account_ref: string;
      recipient_account_ref: string;
      idempotency_key: string;
    }>,
  ): ReyBeamRelayPaymentOutcome | null {
    const outcomes = this.#mesh.flushBorrowedLink(offlineHolder, onlineLender, this.#now());
    const delivered = outcomes.find((row) => row.kind === 'delivered');
    if (delivered === undefined || delivered.kind !== 'delivered') {
      return null;
    }
    return this.#settleAtNode(
      {
        sender_node: offlineHolder,
        settlement_node: settlementNode,
        delivery_domain: delivered.frame.target_domain,
        object: delivered.frame.object,
        delegation: delivered.frame.delegation,
        sender_account_ref: accounts.sender_account_ref,
        recipient_account_ref: accounts.recipient_account_ref,
        idempotency_key: accounts.idempotency_key,
      },
      delivered.frame,
    );
  }

  #settleAtNode(
    input: ReyBeamRelayPaymentInput,
    frame: ReyBeamRelayObjectFrame,
  ): ReyBeamRelayPaymentOutcome {
    const settler = this.#mesh.getNode(input.settlement_node);
    if (settler === undefined || !settler.can_settle_when_online || !settler.online) {
      return {
        delivery: { kind: 'non_delivered', reason: 'SETTLEMENT_NODE_UNAVAILABLE' },
        settlement_stamp: null,
        sender_stamp: null,
        recipient_stamp: null,
      };
    }

    const settlement = this.#settlement.settleOfflineTransfer({
      object_key: frame.object.object_key,
      envelope_digest: frame.object.envelope_digest,
      object: frame.object,
      sender_account_ref: input.sender_account_ref,
      recipient_account_ref: input.recipient_account_ref,
      idempotency_key: input.idempotency_key,
    });

    if (settlement.kind !== 'settled') {
      return {
        delivery: { kind: 'non_delivered', reason: `SETTLEMENT_${settlement.kind.toUpperCase()}` },
        settlement_stamp: null,
        sender_stamp: null,
        recipient_stamp: null,
      };
    }

    const stamp = this.#stamps.createSettledStamp({
      object_key: String(frame.object.object_key),
      envelope_digest: String(frame.object.envelope_digest),
      evidence_ref: settlement.evidence_ref,
      observation_time: this.#now(),
    });

    return Object.freeze({
      delivery: { kind: 'settled', settlement },
      settlement_stamp: stamp,
      sender_stamp: stamp,
      recipient_stamp: stamp,
    });
  }
}

export function defaultRelayDelegation(issuedAt: UtcInstant, maxHops = 4): RelayDelegation {
  return createRelayDelegation({ max_hops: maxHops, issued_at: issuedAt, allowed_partitions: [] });
}