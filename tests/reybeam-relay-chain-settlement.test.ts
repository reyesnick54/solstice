import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId } from '../packages/domain/src/account.ts';
import { Money } from '../packages/money/src/money.ts';
import { asIntentId } from '../packages/permissions/src/action-intent.ts';
import { ACTION_TYPES } from '../packages/permissions/src/action-types.ts';
import { createImmutableApplicationObject } from '../packages/reybeam/src/application/application-object.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../packages/reybeam/src/ids.ts';
import type { ScopedReceipt } from '../packages/reybeam/src/receipt/scoped-receipt.ts';
import { ReyBeamRelayChain, defaultRelayDelegation } from '../packages/reybeam/src/transport/relay-chain.ts';
import type {
  ReyBeamOfflineSettlementRequest,
  ReyBeamSettlementPort,
} from '../packages/reybeam/src/transport/settlement-port.ts';
import {
  SimRelayMesh,
  asSimRelayNodeId,
  domainForSimNode,
} from '../packages/reybeam/src/testing/sim-relay-mesh.ts';
import { balanceOfAccount } from '../services/accounts/src/balances.ts';
import {
  activateCustomer,
  createTestRuntime,
  openIntent,
  NOW,
} from '../services/accounts/src/test-helpers.ts';

const DIGEST = 'c'.repeat(64);

function paymentObject(amountMinor: bigint, recipientRef: string) {
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId('obj-relay-payment-1'),
    object_key: asReyBeamObjectKey('origin:sender|obj:relay-payment-1'),
    envelope_digest: asReyBeamEnvelopeDigest(DIGEST),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(amountMinor, 'USD'),
      memo: 'reybeam-wave3-relay',
    }),
    recipient_authority: Object.freeze({
      recipient_ref: recipientRef,
      authority_digest: 'auth-recipient-1',
    }),
    lifetime_deadline: NOW,
  });
}

function settledStamp(objectKey: string, receiptId: string, evidenceRef: string): ScopedReceipt {
  return {
    receipt_id: receiptId,
    object_key: objectKey,
    envelope_digest: DIGEST,
    issuer_identity: 'issuer:financial-sim',
    authorized_scope: 'SETTLED',
    issuer_sequence: '1',
    observation_time: NOW,
    time_quality: 'AUTHORITY_ATTESTED',
    retention_terms: { policy_id: 'reybeam/wave3', min_retention_until: null },
    result_or_evidence_reference: { kind: 'evidence_ref', ref: evidenceRef },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:financial',
      signature: 'sig:financial',
    },
  };
}

function createSettlementPort(runtime: ReturnType<typeof createTestRuntime>): ReyBeamSettlementPort {
  return {
    settleOfflineTransfer(request: ReyBeamOfflineSettlementRequest) {
      const result = runtime.money.transfer({
        id: asIntentId(request.idempotency_key),
        actionType: ACTION_TYPES.INTERNAL_TRANSFER,
        idempotencyKey: request.idempotency_key,
        actorId: 'operator_1',
        requestedAt: NOW,
        purpose: 'CUSTOMER_TRANSFER',
        payload: {
          sourceAccountId: asAccountId(request.sender_account_ref),
          destinationAccountId: asAccountId(request.recipient_account_ref),
          amount: request.object.economic_terms.transfer,
        },
      });
      if (result.outcome === 'POSTED') {
        return {
          kind: 'settled',
          evidence_ref: `ev-${runtime.evidence.count()}-${request.idempotency_key}`,
          journal_fingerprint: result.journal.id,
        };
      }
      if (result.outcome === 'KERNEL_REFUSED') {
        return {
          kind: 'kernel_refused',
          evidence_ref: `ev-refused-${request.idempotency_key}`,
          status:
            result.decision.status === 'ALLOW'
              ? 'ALLOW_WITHOUT_POST'
              : result.decision.status,
        };
      }
      return {
        kind: 'rejected',
        code: result.code,
        message: result.message,
        evidence_ref: result.evidenceId,
      };
    },
  };
}

describe('ReyBeam Wave 3 relay chain settlement (integration)', () => {
  it('settles after store-and-forward and borrowed-link with Kernel-gated balances', () => {
    const runtime = createTestRuntime();
    const customer = activateCustomer(runtime, 'cust_sender');
    runtime.accountsService.open(openIntent({ id: 'open_s', accountId: 'acct_sender', ownerId: customer.id }));
    runtime.accountsService.open(
      openIntent({ id: 'open_r', accountId: 'acct_recipient', ownerId: customer.id }),
    );
    runtime.money.deposit({
      id: asIntentId('dep_sender'),
      actionType: ACTION_TYPES.POST_DEPOSIT,
      idempotencyKey: 'dep_sender',
      actorId: 'operator_1',
      requestedAt: NOW,
      purpose: 'CUSTOMER_FUNDING',
      payload: { accountId: asAccountId('acct_sender'), amount: Money.fromMinorUnits(5000n, 'USD') },
    });

    const sender = asSimRelayNodeId('node_sender');
    const relay = asSimRelayNodeId('node_relay');
    const settler = asSimRelayNodeId('node_settler');
    const mesh = new SimRelayMesh({
      nodes: [
        {
          node_id: sender,
          domain: domainForSimNode('US', 'sender'),
          operating_partition: 'US',
          reybeam_participating: true,
          online: false,
          can_settle_when_online: false,
        },
        {
          node_id: relay,
          domain: domainForSimNode('US', 'relay'),
          operating_partition: 'US',
          reybeam_participating: true,
          online: false,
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
        { from: sender, to: relay },
        { from: relay, to: settler },
      ],
    });

    const object = paymentObject(1500n, 'acct_recipient');
    const chain = new ReyBeamRelayChain({
      mesh,
      settlement: createSettlementPort(runtime),
      stamps: {
        createSettledStamp: ({ object_key, evidence_ref }) =>
          settledStamp(object_key, `rcpt-settled-${evidence_ref}`, evidence_ref),
      },
      now: () => NOW,
    });

    const firstHop = chain.beamOfflinePayment({
      sender_node: sender,
      settlement_node: settler,
      delivery_domain: domainForSimNode('US', 'settler'),
      object,
      delegation: defaultRelayDelegation(NOW, 3),
      sender_account_ref: 'acct_sender',
      recipient_account_ref: 'acct_recipient',
      idempotency_key: 'reybeam_relay_settle_1',
      fragment_chunk_bytes: 64,
    });
    assert.equal(firstHop.delivery.kind, 'queued');

    const settled = chain.flushBorrowedLinkAndSettle(relay, settler, settler, {
      sender_account_ref: 'acct_sender',
      recipient_account_ref: 'acct_recipient',
      idempotency_key: 'reybeam_relay_settle_1',
    });
    assert.ok(settled);
    assert.equal(settled!.delivery.kind, 'settled');
    assert.equal(settled!.settlement_stamp?.authorized_scope, 'SETTLED');
    assert.equal(settled!.sender_stamp?.envelope_digest, object.envelope_digest);
    assert.equal(settled!.recipient_stamp?.envelope_digest, object.envelope_digest);

    const senderAccount = runtime.accounts.get(asAccountId('acct_sender'))!;
    const recipientAccount = runtime.accounts.get(asAccountId('acct_recipient'))!;
    const senderBalance = balanceOfAccount(runtime.ledger, senderAccount);
    const recipientBalance = balanceOfAccount(runtime.ledger, recipientAccount);
    assert.equal(senderBalance.ok, true);
    assert.equal(recipientBalance.ok, true);
    if (senderBalance.ok && recipientBalance.ok) {
      assert.equal(senderBalance.value.minorUnits, 3500n);
      assert.equal(recipientBalance.value.minorUnits, 1500n);
    }
    runtime.evidence.verifyChain();
  });
});