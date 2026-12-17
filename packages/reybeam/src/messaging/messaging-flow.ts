import type { UtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../application/application-object.ts';
import type { ImmutableApplicationObject } from '../application/application-object.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  type ReyBeamDomain,
} from '../ids.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';
import type {
  ReyBeamOfflineTransferSettlementFacts,
  ReyBeamOfflineTransferSettlementPorts,
} from '../settlement/offline-transfer.ts';
import { settleOfflineTransferThroughKernel } from '../settlement/offline-transfer.ts';
import type { ReyBeamSettlementPort } from '../transport/settlement-port.ts';
import { ReyBeamRelayChain } from '../transport/relay-chain.ts';
import { createRelayDelegation } from '../transport/relay-delegation.ts';
import type { ReyBeamRelayMeshNodeId, ReyBeamRelayMeshPort } from '../transport/relay-mesh-port.ts';
import type { ReyBeamRelayPaymentOutcome } from '../transport/relay-chain.ts';
import { reconcileScopedReceiptBacklog } from '../transport/reconcile-receipts.ts';
import { ReyBeamMessagingConsentRegistry } from './consent.ts';
import { deliverMoneyRequestFederated } from './federation-relay-delivery.ts';
import { ReyBeamMessagingFlowInbox } from './flow-inbox.ts';
import { buildMoneyRequestMessage } from './flow-request-money.ts';
import { messagingScopedReceipt } from './receipts.ts';
import { ReyBeamMessagingThreadStore } from './threads.ts';
import type {
  ReyBeamMessagingAlertSink,
  ReyBeamMoneyRequestMessage,
  ReyBeamMoneyRequestTerms,
} from './types.ts';

export type ReyBeamMessagingFlowNodes = Readonly<{
  readonly receiver_node: ReyBeamRelayMeshNodeId;
  readonly sender_node: ReyBeamRelayMeshNodeId;
  readonly settlement_node: ReyBeamRelayMeshNodeId;
  readonly receiver_domain: ReyBeamDomain;
  readonly sender_domain: ReyBeamDomain;
  readonly settlement_domain: ReyBeamDomain;
  readonly receiver_partition: string;
  readonly sender_partition: string;
}>;

export type ReyBeamMessagingFlowParties = Readonly<{
  readonly receiver_identity_ref: string;
  readonly sender_identity_ref: string;
  readonly conversation_id: string;
  readonly sealing_secret: string;
}>;

export type ReyBeamSubmitMoneyRequestResult =
  | Readonly<{ readonly kind: 'submitted'; readonly request: ReyBeamMoneyRequestMessage }>
  | Readonly<{ readonly kind: 'consent_refused'; readonly code: 'UNAPPROVED_SENDER'; readonly message: string }>
  | Readonly<{ readonly kind: 'federation_queued'; readonly holder_node: ReyBeamRelayMeshNodeId; readonly reason: string }>
  | Readonly<{ readonly kind: 'federation_refused'; readonly code: string; readonly message: string }>;

export type ReyBeamAcceptPaymentResult = Readonly<{
  readonly payment_object: ImmutableApplicationObject;
  readonly relay_outcome: ReyBeamRelayPaymentOutcome;
  readonly receipts: readonly ScopedReceipt[];
}>;

export type ReyBeamMessagingFlowCompletion = Readonly<{
  readonly request: ReyBeamMoneyRequestMessage;
  readonly accept: ReyBeamAcceptPaymentResult;
  readonly reconcile_ok: boolean;
}>;

export class ReyBeamMessagingFlow {
  readonly #mesh: ReyBeamRelayMeshPort;
  readonly #consent: ReyBeamMessagingConsentRegistry;
  readonly #threads: ReyBeamMessagingThreadStore;
  readonly #alerts: ReyBeamMessagingAlertSink;
  readonly #now: () => UtcInstant;
  readonly #settlementPorts: ReyBeamOfflineTransferSettlementPorts;
  readonly #settlementStampKey: string;
  readonly #kernelFacts: (actorId: string) => ReyBeamOfflineTransferSettlementFacts;

  constructor(options: {
    mesh: ReyBeamRelayMeshPort;
    consent: ReyBeamMessagingConsentRegistry;
    threads?: ReyBeamMessagingThreadStore;
    alerts: ReyBeamMessagingAlertSink;
    now: () => UtcInstant;
    settlementPorts: ReyBeamOfflineTransferSettlementPorts;
    settlementStampKey: string;
    kernelFacts: (actorId: string) => ReyBeamOfflineTransferSettlementFacts;
  }) {
    this.#mesh = options.mesh;
    this.#consent = options.consent;
    this.#threads = options.threads ?? new ReyBeamMessagingThreadStore();
    this.#alerts = options.alerts;
    this.#now = options.now;
    this.#settlementPorts = options.settlementPorts;
    this.#settlementStampKey = options.settlementStampKey;
    this.#kernelFacts = options.kernelFacts;
  }

  async submitMoneyRequest(input: {
    parties: ReyBeamMessagingFlowParties;
    nodes: ReyBeamMessagingFlowNodes;
    terms: ReyBeamMoneyRequestTerms;
    request_id: string;
    expires_at: UtcInstant;
    federated_allowed_partitions?: readonly string[];
  }): Promise<ReyBeamSubmitMoneyRequestResult> {
    if (
      !this.#consent.mayRequestMoneyFromPayer({
        requestor_identity_ref: input.parties.receiver_identity_ref,
        payer_identity_ref: input.parties.sender_identity_ref,
      })
    ) {
      this.#alerts.emit({
        kind: 'MONEY_REQUEST_REFUSED',
        conversation_id: input.parties.conversation_id,
        object_key: `thread:${input.parties.conversation_id}|request:${input.request_id}`,
        at: this.#now(),
        local_node_id: input.nodes.sender_node as never,
      });
      return Object.freeze({
        kind: 'consent_refused',
        code: 'UNAPPROVED_SENDER',
        message: 'money request refused before federation: payer has not approved requestor',
      });
    }

    const request = buildMoneyRequestMessage(Object.freeze({
      conversation_id: input.parties.conversation_id,
      request_id: input.request_id,
      requestor_identity_ref: input.parties.receiver_identity_ref,
      payer_identity_ref: input.parties.sender_identity_ref,
      terms: input.terms,
      created_at: this.#now(),
      expires_at: input.expires_at,
      sealing_secret: input.parties.sealing_secret,
    }));

    this.#threads.recordMoneyRequest(request, this.#now());

    const federated = deliverMoneyRequestFederated({
      mesh: this.#mesh,
      consent: this.#consent,
      from_node: input.nodes.receiver_node,
      target_domain: input.nodes.sender_domain,
      recipient_identity_ref: input.parties.sender_identity_ref,
      delivery_partition: input.nodes.sender_partition,
      request,
      now: this.#now(),
      ...(input.federated_allowed_partitions === undefined
        ? {}
        : { allowed_partitions: input.federated_allowed_partitions }),
    });

    if (federated.kind === 'refused') {
      return Object.freeze({
        kind: 'federation_refused',
        code: federated.code,
        message: federated.message,
      });
    }
    if (federated.kind === 'queued') {
      return Object.freeze({
        kind: 'federation_queued',
        holder_node: federated.holder_node,
        reason: federated.reason,
      });
    }

    const senderMailbox = new ReyBeamMessagingFlowInbox(input.nodes.sender_node as never);
    await senderMailbox.admitMoneyRequest(request, this.#now());
    this.#alerts.emit({
      kind: 'MONEY_REQUEST_RECEIVED',
      conversation_id: input.parties.conversation_id,
      object_key: `thread:${input.parties.conversation_id}|request:${input.request_id}`,
      at: this.#now(),
      local_node_id: input.nodes.sender_node as never,
    });
    return Object.freeze({ kind: 'submitted', request });
  }

  acceptPaymentOffline(input: {
    parties: ReyBeamMessagingFlowParties;
    nodes: ReyBeamMessagingFlowNodes;
    request: ReyBeamMoneyRequestMessage;
    /** Kernel actor for offline settlement (must match injected {@link ReyBeamMessagingFlow} facts). */
    settlement_actor_id: string;
    sender_account_ref: string;
    recipient_account_ref: string;
    payment_object_id: string;
    envelope_digest: string;
    idempotency_key: string;
    relay_allowed_partitions?: readonly string[];
  }): ReyBeamAcceptPaymentResult {
    const amount = input.request.terms.amount;
    const paymentObject = createImmutableApplicationObject({
      object_id: asReyBeamObjectId(input.payment_object_id),
      object_key: asReyBeamObjectKey(
        `payment:${input.parties.sender_identity_ref}|req:${input.request.request_id}`,
      ),
      envelope_digest: asReyBeamEnvelopeDigest(input.envelope_digest),
      economic_terms: Object.freeze({
        transfer: Money.fromMinorUnits(amount.minorUnits, amount.currency),
        memo: input.request.terms.memo,
      }),
      recipient_authority: Object.freeze({
        recipient_ref: input.parties.receiver_identity_ref,
        authority_digest: `pay-auth:${input.request.request_id}`,
      }),
      lifetime_deadline: input.request.expires_at,
    });

    const receipts: ScopedReceipt[] = [];
    const objectKey = String(paymentObject.object_key);

    receipts.push(
      messagingScopedReceipt({
        receipt_id: `rcpt-local-${input.request.request_id}`,
        object_key: objectKey,
        envelope_digest: String(paymentObject.envelope_digest),
        authorized_scope: 'LOCAL_QUEUED',
        issuer_identity: 'issuer:transport-sim',
        issuer_kind: 'TRANSPORT',
        observation_time: this.#now(),
      }),
    );

    receipts.push(
      messagingScopedReceipt({
        receipt_id: `rcpt-pay-accepted-${input.request.request_id}`,
        object_key: objectKey,
        envelope_digest: String(paymentObject.envelope_digest),
        authorized_scope: 'PAYMENT_ACCEPTED',
        issuer_identity: 'issuer:financial-sim',
        issuer_kind: 'FINANCIAL',
        observation_time: this.#now(),
      }),
    );

    this.#alerts.emit({
      kind: 'PAYMENT_ACCEPTED_OFFLINE',
      conversation_id: input.parties.conversation_id,
      object_key: objectKey,
      at: this.#now(),
      local_node_id: input.nodes.sender_node as never,
    });

    const chain = new ReyBeamRelayChain({
      mesh: this.#mesh,
      settlement: this.#createRelaySettlementPort(
        input.settlement_actor_id,
        input.sender_account_ref,
        input.recipient_account_ref,
      ),
      stamps: {
        createSettledStamp: ({ object_key, evidence_ref }) =>
          messagingScopedReceipt({
            receipt_id: `rcpt-settled-${input.request.request_id}`,
            object_key,
            envelope_digest: String(paymentObject.envelope_digest),
            authorized_scope: 'SETTLED',
            issuer_identity: 'issuer:financial-sim',
            issuer_kind: 'FINANCIAL',
            observation_time: this.#now(),
            evidence_ref,
          }),
      },
      now: this.#now,
    });

  let relayOutcome = chain.beamOfflinePayment({
      sender_node: input.nodes.sender_node,
      settlement_node: input.nodes.settlement_node,
      delivery_domain: input.nodes.settlement_domain,
      object: paymentObject,
      delegation: createRelayDelegation({
        max_hops: 4,
        issued_at: this.#now(),
        allowed_partitions: input.relay_allowed_partitions ?? [],
      }),
      sender_account_ref: input.sender_account_ref,
      recipient_account_ref: input.recipient_account_ref,
      idempotency_key: input.idempotency_key,
    });

    if (relayOutcome.delivery.kind === 'queued') {
      receipts.push(
        messagingScopedReceipt({
          receipt_id: `rcpt-relay-${input.request.request_id}`,
          object_key: objectKey,
          envelope_digest: String(paymentObject.envelope_digest),
          authorized_scope: 'RELAY_STORED',
          issuer_identity: 'issuer:transport-sim',
          issuer_kind: 'TRANSPORT',
          observation_time: this.#now(),
        }),
      );
    }

    if (relayOutcome.settlement_stamp) {
      receipts.push(relayOutcome.settlement_stamp);
      this.#alerts.emit({
        kind: 'SETTLEMENT_COMPLETED',
        conversation_id: input.parties.conversation_id,
        object_key: objectKey,
        at: this.#now(),
        local_node_id: input.nodes.settlement_node as never,
      });
    }

    this.#threads.append(Object.freeze({
      kind: 'PAYMENT_ACCEPTANCE',
      conversation_id: input.parties.conversation_id,
      object_key: objectKey,
      at: this.#now(),
    }));

    return Object.freeze({
      payment_object: paymentObject,
      relay_outcome: relayOutcome,
      receipts: Object.freeze(receipts),
    });
  }

  flushBorrowedLinkSettlement(input: {
    parties: ReyBeamMessagingFlowParties;
    nodes: ReyBeamMessagingFlowNodes;
    request: ReyBeamMoneyRequestMessage;
    accept: ReyBeamAcceptPaymentResult;
    settlement_actor_id: string;
    offline_holder: ReyBeamRelayMeshNodeId;
    online_lender: ReyBeamRelayMeshNodeId;
    sender_account_ref: string;
    recipient_account_ref: string;
    idempotency_key: string;
  }): ReyBeamAcceptPaymentResult {
    const chain = new ReyBeamRelayChain({
      mesh: this.#mesh,
      settlement: this.#createRelaySettlementPort(
        input.settlement_actor_id,
        input.sender_account_ref,
        input.recipient_account_ref,
      ),
      stamps: {
        createSettledStamp: ({ object_key, evidence_ref }) =>
          messagingScopedReceipt({
            receipt_id: `rcpt-settled-flush-${input.request.request_id}`,
            object_key,
            envelope_digest: String(input.accept.payment_object.envelope_digest),
            authorized_scope: 'SETTLED',
            issuer_identity: 'issuer:financial-sim',
            issuer_kind: 'FINANCIAL',
            observation_time: this.#now(),
            evidence_ref,
          }),
      },
      now: this.#now,
    });

    const flushed = chain.flushBorrowedLinkAndSettle(
      input.offline_holder,
      input.online_lender,
      input.nodes.settlement_node,
      Object.freeze({
        sender_account_ref: input.sender_account_ref,
        recipient_account_ref: input.recipient_account_ref,
        idempotency_key: input.idempotency_key,
      }),
    );

    if (!flushed) {
      return input.accept;
    }

    const receipts = [...input.accept.receipts];
    if (flushed.settlement_stamp) {
      receipts.push(flushed.settlement_stamp);
    }

    this.#alerts.emit({
      kind: 'SETTLEMENT_COMPLETED',
      conversation_id: input.parties.conversation_id,
      object_key: String(input.accept.payment_object.object_key),
      at: this.#now(),
      local_node_id: input.nodes.settlement_node as never,
    });

    return Object.freeze({
      payment_object: input.accept.payment_object,
      relay_outcome: flushed,
      receipts: Object.freeze(receipts),
    });
  }

  markMessageRead(input: {
    parties: ReyBeamMessagingFlowParties;
    nodes: ReyBeamMessagingFlowNodes;
    request: ReyBeamMoneyRequestMessage;
    payment_object: ImmutableApplicationObject;
  }): ScopedReceipt {
    const receipt = messagingScopedReceipt({
      receipt_id: `rcpt-read-${input.request.request_id}`,
      object_key: String(input.payment_object.object_key),
      envelope_digest: String(input.payment_object.envelope_digest),
      authorized_scope: 'READ_OR_HUMAN_ACK',
      issuer_identity: 'issuer:recipient-sim',
      issuer_kind: 'RECIPIENT',
      observation_time: this.#now(),
    });
    this.#alerts.emit({
      kind: 'MESSAGE_READ',
      conversation_id: input.parties.conversation_id,
      object_key: String(input.payment_object.object_key),
      at: this.#now(),
      local_node_id: input.nodes.receiver_node as never,
    });
    return receipt;
  }

  reconcileReceipts(objectKey: string, receipts: readonly ScopedReceipt[]): boolean {
    const forward = reconcileScopedReceiptBacklog(objectKey, receipts, (receipt) =>
      receipt.authorized_scope === 'SETTLED' || receipt.authorized_scope === 'PAYMENT_ACCEPTED'
        ? 'FINANCIAL'
        : receipt.authorized_scope === 'READ_OR_HUMAN_ACK' || receipt.authorized_scope === 'RECIPIENT_STORED'
          ? 'RECIPIENT'
          : 'TRANSPORT',
    );
    if (!forward.ok) {
      return false;
    }
    const reverse = reconcileScopedReceiptBacklog(
      objectKey,
      receipts,
      (receipt) =>
        receipt.authorized_scope === 'SETTLED' || receipt.authorized_scope === 'PAYMENT_ACCEPTED'
          ? 'FINANCIAL'
          : receipt.authorized_scope === 'READ_OR_HUMAN_ACK' || receipt.authorized_scope === 'RECIPIENT_STORED'
            ? 'RECIPIENT'
            : 'TRANSPORT',
      [...receipts.keys()].reverse(),
    );
    if (!reverse.ok) {
      return false;
    }
    return (
      forward.value.financial_outcome?.scope === reverse.value.financial_outcome?.scope &&
      forward.value.financial_outcome?.receipt_id === reverse.value.financial_outcome?.receipt_id
    );
  }

  #createRelaySettlementPort(
    settlementActorId: string,
    senderAccountRef: string,
    recipientAccountRef: string,
  ): ReyBeamSettlementPort {
    return {
      settleOfflineTransfer: (request) => {
        const actorId = settlementActorId;
        const result = settleOfflineTransferThroughKernel({
          object: request.object,
          context: Object.freeze({
            actorId,
            senderAccountId: senderAccountRef,
            recipientAccountId: recipientAccountRef,
            requestedAt: this.#now(),
          }),
          facts: this.#kernelFacts(actorId),
          ports: this.#settlementPorts,
          stampKey: this.#settlementStampKey,
        });
        if (result.kind === 'refused') {
          if (result.decision.status === 'ALLOW') {
            return Object.freeze({
              kind: 'rejected',
              code: 'KERNEL_ALLOW_WITHOUT_SETTLEMENT',
              message: 'kernel ALLOW without settlement journal',
              evidence_ref: result.decision.evidenceRecordId,
            });
          }
          return Object.freeze({
            kind: 'kernel_refused',
            evidence_ref: result.decision.evidenceRecordId,
            status: result.decision.status,
          });
        }
        return Object.freeze({
          kind: 'settled',
          evidence_ref: result.decision.evidenceRecordId,
          journal_fingerprint: result.journal.journalId,
        });
      },
    };
  }
}