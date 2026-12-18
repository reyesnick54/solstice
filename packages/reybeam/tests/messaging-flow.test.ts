import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId } from '@solstice/domain';
import { asCustomerId } from '@solstice/domain';
import { asUtcInstant } from '@solstice/domain';
import { isOk } from '@solstice/domain';
import { Money } from '@solstice/money';
import { ACTION_TYPES, asIntentId, type ExecutionAuthority } from '@solstice/permissions';

import { activateCustomer, createTestRuntime, openIntent, NOW } from '../../../services/accounts/src/test-helpers.ts';
import { balanceOfAccount } from '../../../services/accounts/src/balances.ts';
import type { SimulationRuntime } from '../../../services/accounts/src/runtime.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../services/accounts/src/catalog.ts';

import { domainForSimNode, SimRelayMesh, asSimRelayNodeId } from '../src/testing/sim-relay-mesh.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamRecordedExecutionAuthority,
} from '../src/settlement/offline-transfer.ts';
import type { ReceiptIssuerKind } from '../src/receipt/scope.ts';
import type { ScopedReceipt } from '../src/receipt/scoped-receipt.ts';
import {
  ReyBeamMessagingConsentRegistry,
  ReyBeamMessagingFlow,
  createMessagingAlertSink,
  settlementOutcomesEqual,
  reconcileScopedReceiptBacklog,
  withReyBeamOfflinePolicyFacts,
} from '../src/index.ts';

const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const STAMP_KEY = 'reybeam-messaging-flow-stamp-key';
const DIGEST = 'd'.repeat(64);

function openedAccount(runtime: SimulationRuntime, customerId: string, accountId: string) {
  const customer = activateCustomer(runtime, customerId);
  const opened = runtime.accountsService.open(
    openIntent({ id: `open_${accountId}`, accountId, ownerId: customer.id }),
  );
  assert.equal(opened.outcome, 'OPENED');
  if (opened.outcome !== 'OPENED') {
    throw new Error('expected OPENED');
  }
  return { customer, account: opened.account };
}

function fundAccount(runtime: SimulationRuntime, accountId: string, minor: bigint) {
  const result = runtime.money.deposit({
    id: asIntentId(`fund_${accountId}`),
    actionType: ACTION_TYPES.POST_DEPOSIT,
    idempotencyKey: `fund_${accountId}`,
    actorId: 'operator_1',
    requestedAt: NOW,
    purpose: 'CUSTOMER_FUNDING',
    payload: {
      accountId: asAccountId(accountId),
      amount: Money.fromMinorUnits(minor, 'USD'),
    },
  });
  assert.equal(result.outcome, 'POSTED');
}

function kernelFactsForRuntime(runtime: SimulationRuntime, actorId: string): ReyBeamOfflineTransferSettlementFacts {
  const customer = runtime.customers.get(asCustomerId('cust_sender_messaging'));
  if (!customer) {
    throw new Error('expected sender customer');
  }
  const amount = Money.fromMinorUnits(2_500n, 'USD');
  const base = Object.freeze({
    actor: Object.freeze({
      id: actorId,
      capabilities: Object.freeze([REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE]),
    }),
    customer,
    identity: runtime.identity.service.identityFactsFor(actorId),
    jurisdiction: customer.jurisdiction,
    product: PRODUCT_DEMAND_USD_GB,
    legalEntity: SOLSTICE_UK,
    amount,
  });
  return withReyBeamOfflinePolicyFacts(base as Record<string, unknown>, amount, {
    device_id: 'dev_messaging_flow',
    device_spend_minor_before: 0n,
    beams_in_sync_window: 0,
    delegation_status: 'ACTIVE',
  }) as ReyBeamOfflineTransferSettlementFacts;
}

function createKernelBackedPorts(runtime: SimulationRuntime): ReyBeamOfflineTransferSettlementPorts {
  return {
    submitOfflineTransferSettlement: ({ intent, facts }) => {
      const scopedPayload = Object.freeze({
        ...intent.payload,
        accountId: asAccountId(intent.payload.sender_account_id),
      });
      const decision = runtime.kernel.submit(
        {
          id: asIntentId(intent.id),
          actionType: intent.actionType,
          payload: scopedPayload,
          idempotencyKey: intent.idempotencyKey,
          actorId: intent.actorId,
          requestedAt: intent.requestedAt,
          purpose: intent.purpose,
        },
        facts as never,
      );
      const authority: ReyBeamRecordedExecutionAuthority | null = decision.executionAuthority
        ? Object.freeze({
            authorityId: decision.executionAuthority.authorityId,
            actionType: decision.executionAuthority.actionType,
            accountId: decision.executionAuthority.accountId,
            intentId: decision.executionAuthority.intentId,
            idempotencyKey: decision.executionAuthority.idempotencyKey,
            amountMinorUnits: decision.executionAuthority.amountMinorUnits,
            amountCurrency: decision.executionAuthority.amountCurrency,
            issuedAt: decision.executionAuthority.issuedAt,
            expiresAt: decision.executionAuthority.expiresAt,
            signature: decision.executionAuthority.signature,
          })
        : null;
      return Object.freeze({
        status: decision.status,
        intentId: decision.intentId,
        actionType: decision.actionType,
        evidenceRecordId: decision.evidenceRecordId,
        executionAuthority: authority,
      });
    },
    verifyExecutionAuthority: ({ authority, intent }) => {
      const verified = runtime.issuer.verify(
        {
          authorityId: authority.authorityId,
          actionType: authority.actionType,
          accountId: authority.accountId,
          intentId: authority.intentId,
          idempotencyKey: authority.idempotencyKey,
          amountMinorUnits: authority.amountMinorUnits,
          amountCurrency: authority.amountCurrency,
          issuedAt: authority.issuedAt,
          expiresAt: authority.expiresAt,
          signature: authority.signature,
        },
        {
          actionType: intent.actionType,
          accountId: intent.payload.sender_account_id,
          intentId: intent.id,
        },
        runtime.clock,
      );
      return verified.ok
        ? Object.freeze({ ok: true as const })
        : Object.freeze({
            ok: false as const,
            code: verified.error.code,
            message: verified.error.message,
          });
    },
    postSettlementJournal: ({ authority, intent, evidenceRecordId }) => {
      const payload = intent.payload;
      const amount = Money.fromMinorUnits(
        BigInt(payload.transfer_minor_units),
        payload.transfer_currency,
      );
      const executionAuthority: ExecutionAuthority = Object.freeze({
        authorityId: authority.authorityId,
        actionType: authority.actionType,
        accountId: authority.accountId,
        intentId: authority.intentId,
        idempotencyKey: authority.idempotencyKey,
        amountMinorUnits: authority.amountMinorUnits,
        amountCurrency: authority.amountCurrency,
        issuedAt: authority.issuedAt,
        expiresAt: authority.expiresAt,
        signature: authority.signature,
      });
      const journal = runtime.ledger.postJournal({
        idempotencyKey: authority.idempotencyKey,
        executionAuthority,
        actionType: intent.actionType,
        evidenceRecordId,
        postings: [
          { accountId: asAccountId(payload.sender_account_id), direction: 'DEBIT', amount },
          { accountId: asAccountId(payload.recipient_account_id), direction: 'CREDIT', amount },
        ],
      });
      return Object.freeze({ journalId: journal.id });
    },
  };
}

function crossCellMesh() {
  const receiver = asSimRelayNodeId('node_eu_receiver');
  const euRelay = asSimRelayNodeId('node_eu_gateway');
  const sender = asSimRelayNodeId('node_us_sender');
  const usRelay = asSimRelayNodeId('node_us_relay');
  const settler = asSimRelayNodeId('node_us_settler');
  const mesh = new SimRelayMesh({
    nodes: [
      {
        node_id: receiver,
        domain: domainForSimNode('EU', 'receiver'),
        operating_partition: 'EU',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: euRelay,
        domain: domainForSimNode('EU', 'gateway'),
        operating_partition: 'EU',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: sender,
        domain: domainForSimNode('US', 'sender'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: false,
        can_settle_when_online: false,
      },
      {
        node_id: usRelay,
        domain: domainForSimNode('US', 'relay'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: false,
      },
      {
        node_id: settler,
        domain: domainForSimNode('US', 'settler'),
        operating_partition: 'US',
        reybeam_participating: true,
        online: true,
        can_settle_when_online: true,
      },
    ],
    edges: [
      { from: receiver, to: euRelay },
      { from: euRelay, to: sender },
      { from: sender, to: usRelay },
      { from: usRelay, to: settler },
    ],
  });
  return { mesh, receiver, euRelay, sender, usRelay, settler };
}

describe('ReyBeam Wave 4 messaging flow', () => {
  it('request-to-payment settles to correct balances across two cells', async () => {
    const runtime = createTestRuntime();
    const { account: senderAcct } = openedAccount(runtime, 'cust_sender_messaging', 'acct_sender_msg');
    const { account: receiverAcct } = openedAccount(runtime, 'cust_receiver_messaging', 'acct_receiver_msg');
    fundAccount(runtime, senderAcct.id, 10_000n);
    const amountMinor = 2_500n;

    const { mesh, receiver, sender, usRelay, settler } = crossCellMesh();
    const consent = new ReyBeamMessagingConsentRegistry();
    consent.register({
      owner_identity_ref: 'identity:us-sender',
      approved_peer_identity_refs: new Set(['identity:eu-receiver']),
      operating_partition: 'US',
    });
    consent.register({
      owner_identity_ref: 'identity:eu-receiver',
      approved_peer_identity_refs: new Set(['identity:us-sender']),
      operating_partition: 'EU',
    });

    const alerts = createMessagingAlertSink();
    const flow = new ReyBeamMessagingFlow({
      mesh,
      consent,
      alerts,
      now: () => NOW,
      settlementPorts: createKernelBackedPorts(runtime),
      settlementStampKey: STAMP_KEY,
      kernelFacts: (actorId) => kernelFactsForRuntime(runtime, actorId),
    });

    const parties = Object.freeze({
      receiver_identity_ref: 'identity:eu-receiver',
      sender_identity_ref: 'identity:us-sender',
      conversation_id: 'conv-cross-cell-1',
      sealing_secret: 'thread-secret-1',
    });
    const nodes = Object.freeze({
      receiver_node: receiver,
      sender_node: sender,
      settlement_node: settler,
      receiver_domain: domainForSimNode('EU', 'receiver'),
      sender_domain: domainForSimNode('US', 'sender'),
      settlement_domain: domainForSimNode('US', 'settler'),
      receiver_partition: 'EU',
      sender_partition: 'US',
    });

    const submitted = await flow.submitMoneyRequest({
      parties,
      nodes,
      terms: Object.freeze({
        amount: Money.fromMinorUnits(amountMinor, 'USD'),
        memo: 'wave4-cross-cell',
      }),
      request_id: 'req-cross-cell-1',
      expires_at: DEADLINE,
      federated_allowed_partitions: ['EU', 'US'],
    });
    assert.equal(submitted.kind, 'submitted');

    let accept = flow.acceptPaymentOffline({
      parties,
      nodes,
      request: submitted.request,
      settlement_actor_id: 'operator_1',
      sender_account_ref: senderAcct.id,
      recipient_account_ref: receiverAcct.id,
      payment_object_id: 'pay-obj-1',
      envelope_digest: DIGEST,
      idempotency_key: 'reybeam-msg-settle-1',
      relay_allowed_partitions: ['EU', 'US'],
    });
    if (accept.relay_outcome.delivery.kind === 'queued') {
      accept = flow.flushBorrowedLinkSettlement({
        parties,
        nodes,
        request: submitted.request,
        accept,
        settlement_actor_id: 'operator_1',
        offline_holder: sender,
        online_lender: usRelay,
        sender_account_ref: senderAcct.id,
        recipient_account_ref: receiverAcct.id,
        idempotency_key: 'reybeam-msg-settle-1',
      });
    }

    if (accept.relay_outcome.delivery.kind !== 'settled') {
      assert.fail(
        `expected settled delivery, got ${accept.relay_outcome.delivery.kind}: ${
          accept.relay_outcome.delivery.kind === 'non_delivered' || accept.relay_outcome.delivery.kind === 'queued'
            ? accept.relay_outcome.delivery.reason
            : ''
        }`,
      );
    }

    const readReceipt = flow.markMessageRead({
      parties,
      nodes,
      request: submitted.request,
      payment_object: accept.payment_object,
    });
    const allReceipts = [...accept.receipts, readReceipt];

    assert.equal(flow.reconcileReceipts(String(accept.payment_object.object_key), allReceipts), true);
    assert.ok(alerts.alerts.some((row) => row.kind === 'MONEY_REQUEST_RECEIVED'));
    assert.ok(alerts.alerts.some((row) => row.kind === 'PAYMENT_ACCEPTED_OFFLINE'));
    assert.ok(alerts.alerts.some((row) => row.kind === 'SETTLEMENT_COMPLETED'));
    assert.ok(alerts.alerts.some((row) => row.kind === 'MESSAGE_READ'));

    const senderBal = balanceOfAccount(runtime.ledger, senderAcct);
    const receiverBal = balanceOfAccount(runtime.ledger, receiverAcct);
    assert.equal(isOk(senderBal) && senderBal.value.minorUnits, 7_500n);
    assert.equal(isOk(receiverBal) && receiverBal.value.minorUnits, 2_500n);
  });

  it('reconnect reconciliation is independent of scoped receipt arrival order', () => {
    const objectKey = 'payment:identity:us-sender|req:req-order-1';
    const digest = DIGEST;
    const mk = (scope: ScopedReceipt['authorized_scope'], id: string): ScopedReceipt => ({
      receipt_id: id,
      object_key: objectKey,
      envelope_digest: digest,
      issuer_identity: 'issuer:sim',
      authorized_scope: scope,
      issuer_sequence: '1',
      observation_time: NOW,
      time_quality: 'NTP_SYNCED',
      retention_terms: { policy_id: 'reybeam/wave4', min_retention_until: null },
      result_or_evidence_reference: { kind: 'none' },
      authentication: {
        scheme: 'sim-ed25519',
        public_key_id: 'key:sim',
        signature: `sig:${id}`,
      },
    });
    const receipts: ScopedReceipt[] = [
      mk('LOCAL_QUEUED', 'r1'),
      mk('RELAY_STORED', 'r2'),
      mk('PAYMENT_ACCEPTED', 'r3'),
      mk('SETTLED', 'r4'),
      mk('READ_OR_HUMAN_ACK', 'r5'),
    ];
    const classify = (receipt: ScopedReceipt): ReceiptIssuerKind =>
      receipt.authorized_scope === 'SETTLED' || receipt.authorized_scope === 'PAYMENT_ACCEPTED'
        ? 'FINANCIAL'
        : receipt.authorized_scope === 'READ_OR_HUMAN_ACK'
          ? 'RECIPIENT'
          : 'TRANSPORT';

    const forward = reconcileScopedReceiptBacklog(objectKey, receipts, classify);
    const reverse = reconcileScopedReceiptBacklog(objectKey, receipts, classify, [4, 2, 0, 3, 1]);
    assert.equal(forward.ok, true);
    assert.equal(reverse.ok, true);
    if (forward.ok && reverse.ok) {
      assert.equal(settlementOutcomesEqual(forward.value, reverse.value), true);
      assert.equal(forward.value.financial_outcome?.scope, 'SETTLED');
    }
  });

  it('international partition returns queued without settlement', async () => {
    const receiver = asSimRelayNodeId('node_eu_part_receiver');
    const sender = asSimRelayNodeId('node_us_part_sender');
    const mesh = new SimRelayMesh({
      nodes: [
        {
          node_id: receiver,
          domain: domainForSimNode('EU', 'receiver'),
          operating_partition: 'EU',
          reybeam_participating: true,
          online: true,
          can_settle_when_online: false,
        },
        {
          node_id: sender,
          domain: domainForSimNode('US', 'sender'),
          operating_partition: 'US',
          reybeam_participating: true,
          online: true,
          can_settle_when_online: false,
        },
      ],
      edges: [{ from: receiver, to: sender }],
    });

    const consent = new ReyBeamMessagingConsentRegistry();
    consent.register({
      owner_identity_ref: 'identity:eu-receiver',
      approved_peer_identity_refs: new Set(['identity:us-sender']),
      operating_partition: 'EU',
    });
    consent.register({
      owner_identity_ref: 'identity:us-sender',
      approved_peer_identity_refs: new Set(['identity:eu-receiver']),
      operating_partition: 'US',
    });

    const flow = new ReyBeamMessagingFlow({
      mesh,
      consent,
      alerts: createMessagingAlertSink(),
      now: () => NOW,
      settlementPorts: createKernelBackedPorts(createTestRuntime()),
      settlementStampKey: STAMP_KEY,
      kernelFacts: (actorId) => kernelFactsForRuntime(createTestRuntime(), actorId),
    });

    const result = await flow.submitMoneyRequest({
      parties: Object.freeze({
        receiver_identity_ref: 'identity:eu-receiver',
        sender_identity_ref: 'identity:us-sender',
        conversation_id: 'conv-partition',
        sealing_secret: 'secret',
      }),
      nodes: Object.freeze({
        receiver_node: receiver,
        sender_node: sender,
        settlement_node: sender,
        receiver_domain: domainForSimNode('EU', 'receiver'),
        sender_domain: domainForSimNode('US', 'sender'),
        settlement_domain: domainForSimNode('US', 'sender'),
        receiver_partition: 'EU',
        sender_partition: 'US',
      }),
      terms: Object.freeze({
        amount: Money.fromMinorUnits(100n, 'USD'),
        memo: 'partition-case',
      }),
      request_id: 'req-partition',
      expires_at: DEADLINE,
      federated_allowed_partitions: [],
    });

    assert.equal(result.kind, 'federation_queued');
    if (result.kind === 'federation_queued') {
      assert.match(result.reason, /store-and-forward|OFFLINE|target|PARTITION/i);
    }
  });

  it('refuses a money request from an unapproved sender before settlement', async () => {
    const runtime = createTestRuntime();
    const { mesh, receiver, sender, settler } = crossCellMesh();
    const consent = new ReyBeamMessagingConsentRegistry();
    consent.register({
      owner_identity_ref: 'identity:us-sender',
      approved_peer_identity_refs: new Set(['identity:eu-receiver']),
      operating_partition: 'US',
    });
    consent.register({
      owner_identity_ref: 'identity:eu-receiver',
      approved_peer_identity_refs: new Set(),
      operating_partition: 'EU',
    });

    const flow = new ReyBeamMessagingFlow({
      mesh,
      consent,
      alerts: createMessagingAlertSink(),
      now: () => NOW,
      settlementPorts: createKernelBackedPorts(runtime),
      settlementStampKey: STAMP_KEY,
      kernelFacts: (actorId) => kernelFactsForRuntime(runtime, actorId),
    });

    const refused = await flow.submitMoneyRequest({
      parties: Object.freeze({
        receiver_identity_ref: 'identity:unapproved-sender',
        sender_identity_ref: 'identity:us-sender',
        conversation_id: 'conv-unapproved',
        sealing_secret: 'secret',
      }),
      nodes: Object.freeze({
        receiver_node: receiver,
        sender_node: sender,
        settlement_node: settler,
        receiver_domain: domainForSimNode('EU', 'receiver'),
        sender_domain: domainForSimNode('US', 'sender'),
        settlement_domain: domainForSimNode('US', 'settler'),
        receiver_partition: 'EU',
        sender_partition: 'US',
      }),
      terms: Object.freeze({
        amount: Money.fromMinorUnits(500n, 'USD'),
        memo: 'should-not-settle',
      }),
      request_id: 'req-unapproved',
      expires_at: DEADLINE,
      federated_allowed_partitions: ['EU', 'US'],
    });

    assert.equal(refused.kind, 'consent_refused');
    assert.equal(runtime.ledger.journalCount(), 0);
  });
});