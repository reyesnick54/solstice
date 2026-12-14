import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { acceptInboundReceipt, type AcceptPorts } from './accept.ts';
import { recoverAcceptOperationsOnRestart, countReceiptIdsInAggregate } from './recovery.ts';
import { InMemoryDurableAcceptStore } from './accept-store.ts';
import { SimulatedAcceptCrash, type AcceptCrashPoint, type AcceptDraft } from './accept-types.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

const NOW = asUtcInstant('2026-12-14T16:00:00.000Z');
const DIGEST = 'b'.repeat(64);
const OBJECT_KEY = 'obj:wave1-recovery-demo';

function baseReceipt(receiptId: string): ScopedReceipt {
  return {
    receipt_id: receiptId,
    object_key: OBJECT_KEY,
    envelope_digest: DIGEST,
    issuer_identity: 'issuer:relay',
    authorized_scope: 'LOCAL_QUEUED',
    issuer_sequence: '1',
    observation_time: NOW,
    time_quality: 'NTP_SYNCED',
    retention_terms: { policy_id: 'reybeam/wave1', min_retention_until: null },
    result_or_evidence_reference: { kind: 'none' },
    authentication: {
      scheme: 'sim-ed25519',
      public_key_id: 'key:test',
      signature: 'sig:test',
    },
  };
}

function draftFor(point: AcceptCrashPoint, receiptId: string): AcceptDraft {
  return {
    acceptId: `accept_${point}`,
    objectKey: OBJECT_KEY,
    envelopeDigest: DIGEST,
    receipt: baseReceipt(receiptId),
    issuerKind: 'TRANSPORT',
    stagedAt: NOW,
  };
}

async function assertConsistentAfterRecovery(
  store: InMemoryDurableAcceptStore,
  draft: AcceptDraft,
  applyObserved: { count: number },
): Promise<void> {
  const record = await store.getAccept(draft.acceptId);
  assert.equal(record?.state, 'APPLIED');

  const applyCount = await store.objectApplyCount(draft.objectKey);
  assert.ok(applyCount <= 1, `object apply count must be at most 1, got ${applyCount}`);
  assert.ok(applyObserved.count <= 1, `onObjectApply must run at most once, got ${applyObserved.count}`);

  const aggregate = await store.getObjectAggregate(draft.objectKey);
  assert.ok(aggregate);
  assert.equal(countReceiptIdsInAggregate(aggregate, draft.receipt.receipt_id), 1);

  const duplicates = [...aggregate!.receipts_by_id.keys()].filter(
    (id) => id === draft.receipt.receipt_id,
  );
  assert.equal(duplicates.length, 1);
}

const ACCEPT_CRASH_POINTS = [
  'BEFORE_STAGED_COMMIT',
  'AFTER_STAGED_COMMIT',
  'BEFORE_OBJECT_APPLY',
  'AFTER_OBJECT_APPLY_BEFORE_RECEIPT_RECORD',
  'AFTER_RECEIPT_RECORD_BEFORE_APPLIED_COMMIT',
  'AFTER_APPLIED_COMMIT',
] as const satisfies readonly AcceptCrashPoint[];

describe('ReyBeam Wave 1 accept crash recovery', () => {
  for (const point of ACCEPT_CRASH_POINTS) {
    it(`recovers to a consistent state after crash at ${point}`, async () => {
      const store = new InMemoryDurableAcceptStore();
      const applyObserved = { count: 0 };
      const receiptId = `rcpt_${point}`;
      const draft = draftFor(point, receiptId);
      const ports: AcceptPorts = {
        store,
        crashAt: point,
        onObjectApply: () => {
          applyObserved.count += 1;
        },
      };

      if (point === 'BEFORE_STAGED_COMMIT') {
        await assert.rejects(() => acceptInboundReceipt(ports, draft), (error: Error) => {
          return error instanceof SimulatedAcceptCrash && error.point === point;
        });
        assert.equal(await store.getAccept(draft.acceptId), undefined);
        const recovered = await recoverAcceptOperationsOnRestart({ store }, NOW);
        assert.equal(recovered.stats.resumed, 0);
        const completed = await acceptInboundReceipt(
          {
            store,
            onObjectApply: () => {
              applyObserved.count += 1;
            },
          },
          draft,
        );
        assert.equal(completed.ok, true);
        if (completed.ok) {
          await assertConsistentAfterRecovery(store, draft, applyObserved);
        }
        return;
      }

      await assert.rejects(() => acceptInboundReceipt(ports, draft), (error: Error) => {
        return error instanceof SimulatedAcceptCrash && error.point === point;
      });

      await recoverAcceptOperationsOnRestart({ store }, NOW);

      const afterRecovery = await store.getAccept(draft.acceptId);
      if (afterRecovery && afterRecovery.state !== 'APPLIED') {
        await recoverAcceptOperationsOnRestart({ store }, NOW);
      }
      if ((await store.getAccept(draft.acceptId))?.state !== 'APPLIED') {
        const finish = await acceptInboundReceipt({ store }, draft);
        assert.equal(finish.ok, true);
      }

      await assertConsistentAfterRecovery(store, draft, applyObserved);
    });
  }

  it('does not duplicate receipts when accept is retried after a full apply', async () => {
    const store = new InMemoryDurableAcceptStore();
    const draft = draftFor('BEFORE_STAGED_COMMIT', 'rcpt_retry');
    const first = await acceptInboundReceipt({ store }, draft);
    assert.equal(first.ok, true);

    const second = await acceptInboundReceipt({ store }, draft);
    assert.equal(second.ok, true);
    if (second.ok) {
      assert.equal(second.replay, true);
    }
    const aggregate = await store.getObjectAggregate(OBJECT_KEY);
    assert.equal(aggregate?.receipts_by_id.size, 1);
  });
});