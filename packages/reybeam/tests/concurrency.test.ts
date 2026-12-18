import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import {
  createInMemoryReyBeamCommandIdempotencyStore,
  executeReyBeamCommandAsync,
  type ReyBeamCommandDependencies,
} from '../src/api/index.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectKey,
} from '../src/ids.ts';
import {
  createInMemoryReyBeamDedupStore,
  withIdempotentObjectDeliveryAsync,
} from '../src/durable/dedup.ts';
import {
  createReyBeamOfflineReservePurse,
  offlineReserveConservationHolds,
} from '../src/offline-reserve/purse.ts';
import type { ScopedReceipt } from '../src/receipt/scoped-receipt.ts';
import {
  reconcileScopedReceiptBacklog,
  settlementOutcomesEqual,
} from '../src/transport/reconcile-receipts.ts';
import { createMessagingSimulator } from '../src/testing/messaging-simulator.ts';
import {
  type ReyBeamKernelSettlementDecision,
  type ReyBeamOfflineTransferSettlementPorts,
} from '../src/settlement/offline-transfer.ts';

const NOW = asUtcInstant('2026-12-18T08:00:00.000Z');
const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');
const DIGEST = 'd'.repeat(64);

function scopedReceipt(
  objectKey: string,
  scope: ScopedReceipt['authorized_scope'],
  receiptId: string,
  sequence: string,
): ScopedReceipt {
  return {
    receipt_id: receiptId,
    object_key: objectKey,
    envelope_digest: DIGEST,
    issuer_identity: 'issuer:concurrency-sim',
    authorized_scope: scope,
    issuer_sequence: sequence,
    observation_time: NOW,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/concurrency', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:sim',
      signature: 'sig:sim',
    },
  };
}

describe('ReyBeam concurrency and idempotency hardening', () => {
  it('allows only one allocation when two outbound spends race the same offline reserve', async () => {
    const purse = createReyBeamOfflineReservePurse({
      currency: 'USD',
      spendable_minor: 1_500n,
      reserved_minor: 0n,
    });
    const initial = purse.snapshot();
    const [left, right] = await Promise.all([
      purse.allocateForOutboundSpend(1_000n),
      purse.allocateForOutboundSpend(1_000n),
    ]);
    const outcomes = [left, right];
    const allocated = outcomes.filter((row) => row.kind === 'allocated');
    const rejected = outcomes.filter((row) => row.kind !== 'allocated');
    assert.equal(allocated.length, 1);
    assert.equal(rejected.length, 1);
    const after = purse.snapshot();
    assert.equal(
      offlineReserveConservationHolds({
        initial_spendable_minor: BigInt(initial.spendable_minor),
        initial_reserved_minor: BigInt(initial.reserved_minor),
        spendable_minor: BigInt(after.spendable_minor),
        reserved_minor: BigInt(after.reserved_minor),
      }),
      true,
    );
    assert.equal(BigInt(after.reserved_minor), 1_000n);
    assert.equal(BigInt(after.spendable_minor), 500n);
    assert.equal(BigInt(after.purse_epoch), 1n);
  });

  it('keeps purse epoch monotonic under concurrent decrement attempts', async () => {
    const purse = createReyBeamOfflineReservePurse({
      currency: 'USD',
      spendable_minor: 500n,
      reserved_minor: 0n,
    });
    const attempts = await Promise.all(
      Array.from({ length: 8 }, () => purse.allocateForOutboundSpend(100n)),
    );
    const allocated = attempts.filter((row) => row.kind === 'allocated');
    assert.equal(allocated.length, 5);
    const epochs = allocated.map((row) => (row.kind === 'allocated' ? row.purse_epoch : 0n));
    for (let index = 1; index < epochs.length; index += 1) {
      const prev = epochs[index - 1]!;
      const curr = epochs[index]!;
      assert.equal(curr > prev, true);
    }
    const snap = purse.snapshot();
    assert.equal(BigInt(snap.purse_epoch), 5n);
    assert.equal(BigInt(snap.spendable_minor), 0n);
    assert.equal(BigInt(snap.reserved_minor), 500n);
  });

  it('allows retry after failed settlement once the in-progress reservation is aborted', async () => {
    let settlementExecutions = 0;
    const ports: ReyBeamOfflineTransferSettlementPorts = {
      submitOfflineTransferSettlement: () => {
        settlementExecutions += 1;
        throw new Error('simulated settlement failure');
      },
      verifyExecutionAuthority: () => Object.freeze({ ok: true }),
      postSettlementJournal: () => {
        throw new Error('unexpected journal post');
      },
    };
    const idempotency = createInMemoryReyBeamCommandIdempotencyStore();
    const deps: ReyBeamCommandDependencies = Object.freeze({
      now: () => NOW,
      stampKey: 'stamp-abort',
      idempotency,
      messaging: createMessagingSimulator(),
      settlementPorts: ports,
      kernelFacts: () => Object.freeze({}),
      moneyRequestPolicy: Object.freeze({ isApprovedSender: () => true }),
      moneyRequestEvidence: Object.freeze({
        seal: () => Object.freeze({ evidenceRecordId: 'ev_abort' }),
      }),
    });
    const body = Object.freeze({
      command: 'BEAM_PAYMENT' as const,
      idempotencyKey: 'gateway_idem_abort_1',
      actorId: 'operator_abort',
      sender_account_id: 'acct_sender',
      recipient_account_id: 'acct_receiver',
      recipient_ref: 'identity:receiver',
      amount_minor_units: '100',
      currency: 'USD',
      memo: 'abort',
      object_id: 'obj_abort',
      object_key: 'origin:sender|obj:abort',
      envelope_digest: DIGEST,
      lifetime_deadline: DEADLINE,
      authority_digest: 'auth:abort',
    });
    await assert.rejects(() => executeReyBeamCommandAsync(deps, body));
    assert.equal(settlementExecutions, 1);
    assert.equal(idempotency.size, 0);
  });

  it('races identical gateway idempotency keys without double settlement', async () => {
    let settlementExecutions = 0;
    const ports: ReyBeamOfflineTransferSettlementPorts = {
      submitOfflineTransferSettlement: () => {
        settlementExecutions += 1;
        const decision: ReyBeamKernelSettlementDecision = Object.freeze({
          status: 'BLOCK',
          intentId: 'intent_conc',
          actionType: 'REYBEAM_OFFLINE_TRANSFER_SETTLEMENT',
          evidenceRecordId: 'ev_conc',
          executionAuthority: null,
        });
        return decision;
      },
      verifyExecutionAuthority: () => Object.freeze({ ok: true }),
      postSettlementJournal: () => {
        throw new Error('unexpected journal post in BLOCK scenario');
      },
    };
    const idempotency = createInMemoryReyBeamCommandIdempotencyStore();
    const deps: ReyBeamCommandDependencies = Object.freeze({
      now: () => NOW,
      stampKey: 'stamp-conc',
      idempotency,
      messaging: createMessagingSimulator(),
      settlementPorts: ports,
      kernelFacts: () => Object.freeze({}),
      moneyRequestPolicy: Object.freeze({ isApprovedSender: () => true }),
      moneyRequestEvidence: Object.freeze({
        seal: () => Object.freeze({ evidenceRecordId: 'ev_msg' }),
      }),
    });
    const body = Object.freeze({
      command: 'BEAM_PAYMENT' as const,
      idempotencyKey: 'gateway_idem_race_1',
      actorId: 'operator_conc',
      sender_account_id: 'acct_sender',
      recipient_account_id: 'acct_receiver',
      recipient_ref: 'identity:receiver',
      amount_minor_units: '100',
      currency: 'USD',
      memo: 'race',
      object_id: 'obj_race',
      object_key: 'origin:sender|obj:race',
      envelope_digest: DIGEST,
      lifetime_deadline: DEADLINE,
      authority_digest: 'auth:race',
    });
    const results = await Promise.all(
      Array.from({ length: 12 }, () => executeReyBeamCommandAsync(deps, body)),
    );
    assert.equal(settlementExecutions, 1);
    const ok = results.filter((row) => row.kind === 'ok');
    assert.equal(ok.length, 1);
    assert.equal(ok[0]?.replay, false);
    const replayed = await executeReyBeamCommandAsync(deps, body);
    assert.equal(replayed.kind, 'ok');
    if (replayed.kind === 'ok') {
      assert.equal(replayed.replay, true);
    }
    assert.equal(idempotency.size, 1);
  });

  it('admits identical offline object delivery only once under concurrent handlers', async () => {
    const store = createInMemoryReyBeamDedupStore();
    const identity = Object.freeze({
      object_key: asReyBeamObjectKey('origin:alice|obj:conc-1'),
      envelope_digest: asReyBeamEnvelopeDigest(DIGEST),
    });
    let handlerRuns = 0;
    const runs = await Promise.all(
      Array.from({ length: 10 }, () =>
        withIdempotentObjectDeliveryAsync(store, identity, NOW, async () => {
          handlerRuns += 1;
          return 'ok';
        }),
      ),
    );
    const processed = runs.filter((row) => row.disposition === 'processed');
    const duplicates = runs.filter((row) => row.disposition === 'duplicate');
    assert.equal(handlerRuns, 1);
    assert.equal(processed.length, 1);
    assert.equal(duplicates.length, runs.length - 1);
  });

  it('reconciles overlapping receipt chains in parallel with identical financial outcomes', async () => {
    const objectKeyA = 'origin:sender|obj:chain-a';
    const objectKeyB = 'origin:sender|obj:chain-b';
    const receiptsA = [
      scopedReceipt(objectKeyA, 'LOCAL_QUEUED', 'rcpt-a-1', '1'),
      scopedReceipt(objectKeyA, 'RELAY_STORED', 'rcpt-a-2', '2'),
      scopedReceipt(objectKeyA, 'SETTLED', 'rcpt-a-3', '3'),
    ];
    const receiptsB = [
      scopedReceipt(objectKeyB, 'LOCAL_QUEUED', 'rcpt-b-1', '1'),
      scopedReceipt(objectKeyB, 'SETTLED', 'rcpt-b-2', '2'),
    ];
    const classify = (receipt: ScopedReceipt) =>
      receipt.authorized_scope === 'SETTLED' ? 'FINANCIAL' : 'TRANSPORT';

    const parallel = await Promise.all([
      reconcileScopedReceiptBacklog(objectKeyA, receiptsA, classify, [2, 0, 1]),
      reconcileScopedReceiptBacklog(objectKeyB, receiptsB, classify, [1, 0]),
      reconcileScopedReceiptBacklog(objectKeyA, receiptsA, classify),
      reconcileScopedReceiptBacklog(objectKeyB, receiptsB, classify, [0, 1]),
    ]);
    for (const result of parallel) {
      assert.equal(result.ok, true);
    }
    const baselineA = reconcileScopedReceiptBacklog(objectKeyA, receiptsA, classify);
    const baselineB = reconcileScopedReceiptBacklog(objectKeyB, receiptsB, classify);
    assert.equal(baselineA.ok, true);
    assert.equal(baselineB.ok, true);
    if (baselineA.ok && baselineB.ok && parallel[0].ok && parallel[2].ok) {
      assert.equal(settlementOutcomesEqual(baselineA.value, parallel[0].value), true);
      assert.equal(settlementOutcomesEqual(baselineA.value, parallel[2].value), true);
    }
    if (baselineB.ok && parallel[1].ok && parallel[3].ok) {
      assert.equal(settlementOutcomesEqual(baselineB.value, parallel[1].value), true);
      assert.equal(settlementOutcomesEqual(baselineB.value, parallel[3].value), true);
    }
  });

});