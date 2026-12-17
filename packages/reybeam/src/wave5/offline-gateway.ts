/**
 * Thin Wave 5 gateway: orchestrates messaging flow and collects release-gate telemetry.
 * No business rules beyond composition; settlement stays on injected Wave 2 ports.
 */

import type { UtcInstant } from '@solstice/domain';

import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type { ReyBeamEnvelopeDigest } from '../ids.ts';
import { checkReyBeamWave1Invariants } from '../durable/invariants.ts';
import { EMPTY_REYBEAM_DURABLE_SNAPSHOT } from '../durable/types.ts';
import type { ReyBeamRelayEventRecord } from '../transport/release-gate.ts';
import type { ReyBeamMessagingContentObservation } from '../messaging/release-gate.ts';
import type { ReyBeamWave2SettlementAttempt } from '../settlement/wave2-path.ts';
import {
  ReyBeamMessagingFlow,
  type ReyBeamMessagingFlowCompletion,
  type ReyBeamMessagingFlowNodes,
  type ReyBeamMessagingFlowParties,
} from '../messaging/messaging-flow.ts';
import type {
  ReyBeamOfflineTransferSettlementFacts,
  ReyBeamOfflineTransferSettlementPorts,
} from '../settlement/offline-transfer.ts';
import type { ReyBeamRelayMeshPort } from '../transport/relay-mesh-port.ts';
import type { ReyBeamMessagingAlertSink, ReyBeamMoneyRequestTerms } from '../messaging/types.ts';
import { ReyBeamMessagingConsentRegistry } from '../messaging/consent.ts';

export type ReyBeamOfflineGatewayTelemetry = Readonly<{
  readonly envelope_digest_trace: readonly ReyBeamEnvelopeDigest[];
  readonly relay_events: readonly ReyBeamRelayEventRecord[];
  readonly content_observations: readonly ReyBeamMessagingContentObservation[];
  readonly settlement_attempts: readonly ReyBeamWave2SettlementAttempt[];
}>;

export class ReyBeamOfflineGateway {
  readonly #flow: ReyBeamMessagingFlow;
  readonly #telemetry: {
    envelope_digest_trace: ReyBeamEnvelopeDigest[];
    relay_events: ReyBeamRelayEventRecord[];
    content_observations: ReyBeamMessagingContentObservation[];
    settlement_attempts: ReyBeamWave2SettlementAttempt[];
  };

  constructor(options: {
    mesh: ReyBeamRelayMeshPort;
    consent: ReyBeamMessagingConsentRegistry;
    alerts: ReyBeamMessagingAlertSink;
    now: () => UtcInstant;
    settlementPorts: ReyBeamOfflineTransferSettlementPorts;
    settlementStampKey: string;
    kernelFacts: (actorId: string) => ReyBeamOfflineTransferSettlementFacts;
  }) {
    this.#flow = new ReyBeamMessagingFlow(options);
    this.#telemetry = {
      envelope_digest_trace: [],
      relay_events: [],
      content_observations: [],
      settlement_attempts: [],
    };
  }

  get flow(): ReyBeamMessagingFlow {
    return this.#flow;
  }

  recordEnvelopeDigest(digest: ReyBeamEnvelopeDigest): void {
    this.#telemetry.envelope_digest_trace.push(digest);
  }

  recordRelayEvent(event: ReyBeamRelayEventRecord): void {
    this.#telemetry.relay_events.push(event);
  }

  recordContentObservation(row: ReyBeamMessagingContentObservation): void {
    this.#telemetry.content_observations.push(row);
  }

  recordSettlementAttempt(attempt: ReyBeamWave2SettlementAttempt): void {
    this.#telemetry.settlement_attempts.push(attempt);
  }

  exportTelemetry(): ReyBeamOfflineGatewayTelemetry {
    return Object.freeze({
      envelope_digest_trace: Object.freeze([...this.#telemetry.envelope_digest_trace]),
      relay_events: Object.freeze([...this.#telemetry.relay_events]),
      content_observations: Object.freeze([...this.#telemetry.content_observations]),
      settlement_attempts: Object.freeze([...this.#telemetry.settlement_attempts]),
    });
  }

  wave1InvariantSnapshot() {
    return checkReyBeamWave1Invariants(EMPTY_REYBEAM_DURABLE_SNAPSHOT);
  }

  async completeOfflineMoneyFlow(input: {
    parties: ReyBeamMessagingFlowParties;
    nodes: ReyBeamMessagingFlowNodes;
    terms: ReyBeamMoneyRequestTerms;
    request_id: string;
    expires_at: UtcInstant;
    federated_allowed_partitions: readonly string[];
    settlement_actor_id: string;
    sender_account_ref: string;
    recipient_account_ref: string;
    payment_object_id: string;
    envelope_digest: string;
    idempotency_key: string;
    relay_allowed_partitions: readonly string[];
    offline_holder?: ReyBeamMessagingFlowNodes['sender_node'];
    online_lender?: ReyBeamMessagingFlowNodes['sender_node'];
  }): Promise<
    | Readonly<{ readonly kind: 'completed'; readonly completion: ReyBeamMessagingFlowCompletion }>
    | Readonly<{ readonly kind: 'failed'; readonly stage: string; readonly detail: string }>
  > {
    const submitted = await this.#flow.submitMoneyRequest({
      parties: input.parties,
      nodes: input.nodes,
      terms: input.terms,
      request_id: input.request_id,
      expires_at: input.expires_at,
      federated_allowed_partitions: input.federated_allowed_partitions,
    });
    if (submitted.kind !== 'submitted') {
      return Object.freeze({
        kind: 'failed',
        stage: 'submit_money_request',
        detail: submitted.kind,
      });
    }

    let accept = this.#flow.acceptPaymentOffline({
      parties: input.parties,
      nodes: input.nodes,
      request: submitted.request,
      settlement_actor_id: input.settlement_actor_id,
      sender_account_ref: input.sender_account_ref,
      recipient_account_ref: input.recipient_account_ref,
      payment_object_id: input.payment_object_id,
      envelope_digest: input.envelope_digest,
      idempotency_key: input.idempotency_key,
      relay_allowed_partitions: input.relay_allowed_partitions,
    });

    if (
      accept.relay_outcome.delivery.kind === 'queued' &&
      input.offline_holder !== undefined &&
      input.online_lender !== undefined
    ) {
      accept = this.#flow.flushBorrowedLinkSettlement({
        parties: input.parties,
        nodes: input.nodes,
        request: submitted.request,
        accept,
        settlement_actor_id: input.settlement_actor_id,
        offline_holder: input.offline_holder,
        online_lender: input.online_lender,
        sender_account_ref: input.sender_account_ref,
        recipient_account_ref: input.recipient_account_ref,
        idempotency_key: input.idempotency_key,
      });
    }

    if (accept.relay_outcome.delivery.kind !== 'settled') {
      return Object.freeze({
        kind: 'failed',
        stage: 'relay_settlement',
        detail: accept.relay_outcome.delivery.kind,
      });
    }

    const readReceipt = this.#flow.markMessageRead({
      parties: input.parties,
      nodes: input.nodes,
      request: submitted.request,
      payment_object: accept.payment_object,
    });
    const receipts: ScopedReceipt[] = [...accept.receipts, readReceipt];
    const reconcile_ok = this.#flow.reconcileReceipts(
      String(accept.payment_object.object_key),
      receipts,
    );

    return Object.freeze({
      kind: 'completed',
      completion: Object.freeze({
        request: submitted.request,
        accept,
        reconcile_ok,
      }),
    });
  }
}