import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../src/application/application-object.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../src/ids.ts';
import type { ScopedReceipt } from '../src/receipt/scoped-receipt.ts';
import { reconcileScopedReceiptBacklog, settlementOutcomesEqual } from '../src/transport/reconcile-receipts.ts';
import { createRelayDelegation } from '../src/transport/relay-delegation.ts';
import { ReyBeamRelayChain, defaultRelayDelegation } from '../src/transport/relay-chain.ts';
import {
  SimRelayMesh,
  asSimRelayNodeId,
  domainForSimNode,
} from '../src/testing/sim-relay-mesh.ts';

const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const NOW = asUtcInstant('2026-08-13T15:00:00.000Z');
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
    lifetime_deadline: DEADLINE,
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

function transportStamp(objectKey: string, scope: 'RELAY_STORED' | 'LOCAL_QUEUED', receiptId: string): ScopedReceipt {
  return {
    receipt_id: receiptId,
    object_key: objectKey,
    envelope_digest: DIGEST,
    issuer_identity: 'issuer:relay-sim',
    authorized_scope: scope,
    issuer_sequence: '1',
    observation_time: NOW,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave3', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:relay',
      signature: 'sig:relay',
    },
  };
}

describe('ReyBeam Wave 3 relay chain', () => {
  it('reconnect reconciliation is independent of receipt arrival order', () => {
    const objectKey = 'origin:sender|obj:relay-payment-1';
    const receipts = [
      transportStamp(objectKey, 'LOCAL_QUEUED', 'rcpt-local'),
      transportStamp(objectKey, 'RELAY_STORED', 'rcpt-relay'),
      settledStamp(objectKey, 'rcpt-settled', 'ev-order-test'),
    ];

    const forward = reconcileScopedReceiptBacklog(objectKey, receipts, (receipt) =>
      receipt.authorized_scope === 'SETTLED' ? 'FINANCIAL' : 'TRANSPORT',
    );
    const reverse = reconcileScopedReceiptBacklog(
      objectKey,
      receipts,
      (receipt) => (receipt.authorized_scope === 'SETTLED' ? 'FINANCIAL' : 'TRANSPORT'),
      [2, 0, 1],
    );
    assert.equal(forward.ok, true);
    assert.equal(reverse.ok, true);
    if (forward.ok && reverse.ok) {
      assert.equal(settlementOutcomesEqual(forward.value, reverse.value), true);
      assert.equal(forward.value.financial_outcome?.scope, 'SETTLED');
    }
  });

  it('international partition stays queued or non-delivered without a fabricated route', () => {
    const sender = asSimRelayNodeId('node_us_sender');
    const euRelay = asSimRelayNodeId('node_eu_relay');
    const mesh = new SimRelayMesh({
      nodes: [
        {
          node_id: sender,
          domain: domainForSimNode('US', 'sender'),
          operating_partition: 'US',
          reybeam_participating: true,
          online: true,
          can_settle_when_online: false,
        },
        {
          node_id: euRelay,
          domain: domainForSimNode('EU', 'relay'),
          operating_partition: 'EU',
          reybeam_participating: true,
          online: true,
          can_settle_when_online: true,
        },
      ],
      edges: [{ from: sender, to: euRelay }],
    });

    const object = paymentObject(500n, 'acct_recipient');
    const chain = new ReyBeamRelayChain({
      mesh,
      settlement: {
        settleOfflineTransfer: () => {
          throw new Error('settlement must not run for unreachable partition');
        },
      },
      stamps: {
        createSettledStamp: () => settledStamp(String(object.object_key), 'rcpt-unused', 'ev-unused'),
      },
      now: () => NOW,
    });

    const outcome = chain.beamOfflinePayment({
      sender_node: sender,
      settlement_node: euRelay,
      delivery_domain: domainForSimNode('EU', 'relay'),
      object,
      delegation: createRelayDelegation({ max_hops: 2, issued_at: NOW, allowed_partitions: [] }),
      sender_account_ref: 'acct_sender',
      recipient_account_ref: 'acct_recipient',
      idempotency_key: 'reybeam_partition_block',
    });

    assert.ok(outcome.delivery.kind === 'non_delivered' || outcome.delivery.kind === 'queued');
    if (outcome.delivery.kind === 'non_delivered') {
      assert.equal(outcome.delivery.reason, 'PARTITION_UNREACHABLE');
    }
    assert.equal(outcome.settlement_stamp, null);
  });

  it('store-and-forward queues on offline hops before borrowed-link settlement', () => {
    const sender = asSimRelayNodeId('node_sender_sf');
    const relay = asSimRelayNodeId('node_relay_sf');
    const settler = asSimRelayNodeId('node_settler_sf');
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

    const object = paymentObject(100n, 'acct_recipient');
    const chain = new ReyBeamRelayChain({
      mesh,
      settlement: {
        settleOfflineTransfer: () => ({
          kind: 'settled',
          evidence_ref: 'ev-sim',
          journal_fingerprint: 'jf-sim',
        }),
      },
      stamps: {
        createSettledStamp: ({ object_key, evidence_ref }) =>
          settledStamp(object_key, `rcpt-${evidence_ref}`, evidence_ref),
      },
      now: () => NOW,
    });

    const hop = chain.beamOfflinePayment({
      sender_node: sender,
      settlement_node: settler,
      delivery_domain: domainForSimNode('US', 'settler'),
      object,
      delegation: defaultRelayDelegation(NOW, 3),
      sender_account_ref: 'acct_sender',
      recipient_account_ref: 'acct_recipient',
      idempotency_key: 'reybeam_sf',
    });
    assert.equal(hop.delivery.kind, 'queued');
    assert.equal(mesh.peekQueue(relay).length, 1);
    assert.equal(mesh.peekQueue(relay)[0]!.object.envelope_digest, object.envelope_digest);
  });
});