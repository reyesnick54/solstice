import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  createInMemoryDurableAcceptPort,
  finalizeDurableAccept,
  isDurableAcceptCommitted,
  stageDurableAccept,
} from './atomic-accept.ts';
import {
  emptyCommitGatedReceiptRegistry,
  issueScopedReceiptForCommittedAccept,
  type CommitGatedReceiptRegistry,
} from './receipt-issue.ts';
import type { ScopedReceipt } from '../receipt/scoped-receipt.ts';

const DIGEST = 'b'.repeat(64);
const ACCEPT_ID = 'accept:wave1-demo';
const OBJECT_KEY = 'obj:wave1-demo';
const STAGED_AT = asUtcInstant('2026-02-01T10:00:00.000Z');
const COMMITTED_AT = asUtcInstant('2026-02-01T10:00:01.000Z');
const OBS = asUtcInstant('2026-02-01T10:00:02.000Z');

function scopeReceipt(scope: ScopedReceipt['authorized_scope'], receiptId: string): ScopedReceipt {
  return {
    receipt_id: receiptId,
    object_key: OBJECT_KEY,
    envelope_digest: DIGEST,
    issuer_identity: 'issuer:relay',
    authorized_scope: scope,
    issuer_sequence: '1',
    observation_time: OBS,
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

function issueLocalQueued(
  port: ReturnType<typeof createInMemoryDurableAcceptPort>['port'],
  registry: CommitGatedReceiptRegistry | null,
) {
  return issueScopedReceiptForCommittedAccept(
    port,
    ACCEPT_ID,
    registry,
    scopeReceipt('LOCAL_QUEUED', 'rcpt-local-1'),
    'TRANSPORT',
  );
}

describe('ReyBeam commit-gated scoped receipt issuance', () => {
  it('yields no receipt when a simulated crash happens before durable commit', () => {
    const { port, state } = createInMemoryDurableAcceptPort();
    const staged = stageDurableAccept(
      port,
      { accept_id: ACCEPT_ID, object_key: OBJECT_KEY, envelope_digest: DIGEST },
      STAGED_AT,
    );
    assert.equal(staged.ok, true);
    assert.equal(isDurableAcceptCommitted(port, ACCEPT_ID), false);

    const beforeCommit = issueLocalQueued(port, null);
    assert.equal(beforeCommit.ok, false);
    if (!beforeCommit.ok) {
      assert.equal(beforeCommit.error.code, 'OBJECT_NOT_COMMITTED');
    }

    const crashed = finalizeDurableAccept(port, ACCEPT_ID, COMMITTED_AT, {
      injectCrashBeforeCommit: true,
    });
    assert.equal(crashed.ok, false);
    if (!crashed.ok) {
      assert.equal(crashed.error.code, 'CRASH_BEFORE_COMMIT');
    }
    assert.equal(isDurableAcceptCommitted(port, ACCEPT_ID), false);
    assert.equal(state.committed.size, 0);
    assert.equal(state.staged.size, 1);

    const afterCrash = issueLocalQueued(port, null);
    assert.equal(afterCrash.ok, false);
    if (!afterCrash.ok) {
      assert.equal(afterCrash.error.code, 'OBJECT_NOT_COMMITTED');
    }
  });

  it('emits exactly one receipt per scope transition after commit', () => {
    const { port } = createInMemoryDurableAcceptPort();
    assert.equal(
      stageDurableAccept(
        port,
        { accept_id: ACCEPT_ID, object_key: OBJECT_KEY, envelope_digest: DIGEST },
        STAGED_AT,
      ).ok,
      true,
    );

    const committed = finalizeDurableAccept(port, ACCEPT_ID, COMMITTED_AT);
    assert.equal(committed.ok, true);
    assert.equal(isDurableAcceptCommitted(port, ACCEPT_ID), true);

    let registry: CommitGatedReceiptRegistry | null = null;
    const first = issueLocalQueued(port, registry);
    assert.equal(first.ok, true);
    if (first.ok) {
      registry = first.value.registry;
      assert.equal(first.value.outcome.idempotent_replay, false);
      assert.equal(registry.receipts_by_scope.size, 1);
      assert.equal(first.value.outcome.receipt.authorized_scope, 'LOCAL_QUEUED');
    }

    const secondScope = issueScopedReceiptForCommittedAccept(
      port,
      ACCEPT_ID,
      registry,
      scopeReceipt('RELAY_STORED', 'rcpt-relay-1'),
      'TRANSPORT',
    );
    assert.equal(secondScope.ok, true);
    if (secondScope.ok) {
      registry = secondScope.value.registry;
      assert.equal(registry.receipts_by_scope.size, 2);
    }
  });

  it('does not duplicate a receipt when issuance is retried after commit', () => {
    const { port } = createInMemoryDurableAcceptPort();
    assert.equal(
      stageDurableAccept(
        port,
        { accept_id: ACCEPT_ID, object_key: OBJECT_KEY, envelope_digest: DIGEST },
        STAGED_AT,
      ).ok,
      true,
    );
    assert.equal(finalizeDurableAccept(port, ACCEPT_ID, COMMITTED_AT).ok, true);

    const first = issueLocalQueued(port, null);
    assert.equal(first.ok, true);
    if (!first.ok) {
      return;
    }
    const registryAfterFirst = first.value.registry;
    assert.equal(registryAfterFirst.receipts_by_scope.size, 1);

    const retrySameId = issueLocalQueued(port, registryAfterFirst);
    assert.equal(retrySameId.ok, true);
    if (retrySameId.ok) {
      assert.equal(retrySameId.value.outcome.idempotent_replay, true);
      assert.equal(
        retrySameId.value.outcome.receipt.receipt_id,
        first.value.outcome.receipt.receipt_id,
      );
      assert.equal(retrySameId.value.registry.receipts_by_scope.size, 1);
    }

    const conflictingRetry = issueScopedReceiptForCommittedAccept(
      port,
      ACCEPT_ID,
      registryAfterFirst,
      scopeReceipt('LOCAL_QUEUED', 'rcpt-local-different'),
      'TRANSPORT',
    );
    assert.equal(conflictingRetry.ok, false);
    if (!conflictingRetry.ok) {
      assert.equal(conflictingRetry.error.code, 'COMMITTED_BINDING_MISMATCH');
    }
  });
});