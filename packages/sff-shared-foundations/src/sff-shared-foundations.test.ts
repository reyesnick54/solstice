import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseProtocolMoneyAmount, protocolMoneyFromMoney } from './amounts.ts';
import { commitmentSafeProjection } from './privacy/classification.ts';
import { encodeCanonicalValue, protocolRecordToCanonical } from './serialization/codec.ts';
import { domainSeparatedSffHash, objectCommitmentId, rejectJsonConsensusHash } from './serialization/hash.ts';
import { applyEconomicTransition } from './lifecycle/transitions.ts';
import {
  applyIdempotentReplay,
  assertValidIdempotencyKey,
  idempotencyFingerprint,
} from './idempotency/requirements.ts';
import { assertKeyPurposeForDomain } from './keys/key-separation.ts';
import { verifyReplayAdmission } from './security/replay.ts';
import { SFF_THREATS, SFF_THREAT_CONTROLS } from './security/threat-model.ts';
import { FIXTURE_ECONOMIC_INTENT_RECORD, FIXTURE_INSTANT, GOLDEN_HASH_VECTORS } from './fixtures/vectors.ts';
import { runSffIntegrationHarness } from './harness/integration.ts';
import { Money } from '@solstice/money';

describe('SFF 3.0 serialization and hashing', () => {
  it('produces deterministic canonical bytes', () => {
    const first = encodeCanonicalValue(protocolRecordToCanonical({ b: '2', a: '1' }));
    const second = encodeCanonicalValue(protocolRecordToCanonical({ a: '1', b: '2' }));
    assert.deepEqual(first, second);
  });

  it('rejects floating-point in canonical encoding', () => {
    assert.throws(() => encodeCanonicalValue({ amount: 1.5 as unknown as string }), /forbids IEEE-754/);
  });

  it('matches golden hash vectors', () => {
    for (const vector of GOLDEN_HASH_VECTORS) {
      const computed = objectCommitmentId(vector.domain, vector.record);
      assert.equal(computed, vector.expectedCommitmentId);
      assert.equal(computed, domainSeparatedSffHash(vector.domain, protocolRecordToCanonical(vector.record)));
    }
  });

  it('rejects JSON consensus hashing', () => {
    assert.throws(() => rejectJsonConsensusHash(), /JSON\.stringify/);
  });
});

describe('SFF 3.0 monetary amounts', () => {
  it('round-trips integer minor units', () => {
    const money = Money.fromMinorUnits(42n, 'USD');
    const parsed = parseProtocolMoneyAmount(protocolMoneyFromMoney(money));
    assert.equal(parsed.minorUnits, 42n);
    assert.equal(parsed.currency, 'USD');
  });
});

describe('SFF 3.0 lifecycle', () => {
  it('rejects invalid state transitions', () => {
    const record = {
      transactionId: 'txn_test',
      state: 'FINALIZED' as const,
      stateEnteredAt: FIXTURE_INSTANT,
      irreversibleFinalityAt: FIXTURE_INSTANT,
      reversalTransactionId: null,
    };
    const outcome = applyEconomicTransition(record, 'CREATED', FIXTURE_INSTANT);
    assert.equal(outcome.applied, false);
    assert.equal(outcome.reason, 'INVALID_STATE_TRANSITION');
  });

  it('requires a new transaction for reversal after reconciliation', () => {
    const record = {
      transactionId: 'txn_test',
      state: 'RECONCILED' as const,
      stateEnteredAt: FIXTURE_INSTANT,
      irreversibleFinalityAt: FIXTURE_INSTANT,
      reversalTransactionId: null,
    };
    const withoutRef = applyEconomicTransition(record, 'REVERSED', FIXTURE_INSTANT);
    assert.equal(withoutRef.applied, false);
    assert.equal(withoutRef.reason, 'REVERSAL_REQUIRES_NEW_TRANSACTION');

    const withRef = applyEconomicTransition(record, 'REVERSED', FIXTURE_INSTANT, 'txn_reversal_compensating');
    assert.equal(withRef.applied, true);
    assert.equal(withRef.record.reversalTransactionId, 'txn_reversal_compensating');
  });
});

describe('SFF 3.0 idempotency and replay', () => {
  it('enforces idempotency key length', () => {
    assert.throws(() => assertValidIdempotencyKey('short'), /at least/);
  });

  it('detects duplicate financial effects', () => {
    const fp = idempotencyFingerprint({
      actorId: 'actor',
      corridorId: 'corr',
      idempotencyKey: 'fixture-idempotency-key-0001',
      actionType: 'CUSTOMER_TRANSFER',
    });
    const base = {
      fingerprint: fp,
      state: 'COMPLETED' as const,
      firstSeenAt: FIXTURE_INSTANT,
      lastSeenAt: FIXTURE_INSTANT,
      resultCommitmentId: 'commit_a',
    };
    assert.throws(
      () => applyIdempotentReplay(base, 'COMPLETED', 'commit_b', FIXTURE_INSTANT),
      /DUPLICATE_FINANCIAL_EFFECT/,
    );
  });

  it('rejects replayed nonces', () => {
    const seen = new Set<string>([FIXTURE_ECONOMIC_INTENT_RECORD.replay.nonce]);
    assert.throws(
      () =>
        verifyReplayAdmission(
          FIXTURE_ECONOMIC_INTENT_RECORD.replay,
          { actorId: FIXTURE_ECONOMIC_INTENT_RECORD.actorId },
          FIXTURE_INSTANT,
          seen,
        ),
      /duplicate nonce/,
    );
  });
});

describe('SFF 3.0 privacy and key separation', () => {
  it('redacts sensitive fields from public commitments', () => {
    const projection = commitmentSafeProjection('EconomicIntent', {
      actorId: 'actor_secret',
      actionType: 'CUSTOMER_TRANSFER',
    });
    assert.equal(projection.actorId, '[REDACTED]');
    assert.equal(projection.actionType, 'CUSTOMER_TRANSFER');
  });

  it('enforces financial authorization key separation', () => {
    assert.throws(
      () => assertKeyPurposeForDomain('COMMUNICATION', 'SFF_EXECUTION_AUTHORITY_V1'),
      /KEY_SEPARATION_VIOLATION/,
    );
    assert.doesNotThrow(() =>
      assertKeyPurposeForDomain('FINANCIAL_AUTHORIZATION', 'SFF_EXECUTION_AUTHORITY_V1'),
    );
  });
});

describe('SFF 3.0 threat model coverage', () => {
  it('documents every required threat with mitigations', () => {
    const required = [
      'REPLAY_ATTACK',
      'DUPLICATE_FINANCIAL_EFFECT',
      'COMPROMISED_PROVIDER_CREDENTIALS',
      'FALSE_SETTLEMENT_CONFIRMATION',
      'MALICIOUS_AI_AGENT',
      'IDENTITY_SPOOFING',
      'CROSS_TENANT_DATA_EXPOSURE',
      'UNAUTHORIZED_ASSET_ISSUANCE',
      'NETWORK_PARTITION',
      'STALE_FINANCIAL_STATE',
      'MESSAGE_TAMPERING',
      'EXTERNAL_PROVIDER_INSOLVENCY',
      'METADATA_LEAKAGE',
    ];
    for (const threat of required) {
      assert.ok((SFF_THREATS as readonly string[]).includes(threat));
      assert.ok(SFF_THREAT_CONTROLS[threat as keyof typeof SFF_THREAT_CONTROLS].mitigations.length > 0);
    }
  });
});

describe('SFF 3.0 simulation harness', () => {
  it('runs ATLAS profile without live connectivity', () => {
    const report = runSffIntegrationHarness('ATLAS');
    assert.ok(report.steps.every((step) => step.ok));
    assert.equal(report.transaction.state, 'RECONCILED');
  });
});