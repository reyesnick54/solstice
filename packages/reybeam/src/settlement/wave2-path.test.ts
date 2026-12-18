import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  kernelDecisionSettlesNothing,
  validateWave2SettlementAttempt,
  type ReyBeamWave2SettlementAttempt,
} from './wave2-path.ts';

function attempt(overrides: Partial<ReyBeamWave2SettlementAttempt> = {}): ReyBeamWave2SettlementAttempt {
  return Object.freeze({
    path_id: REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
    intent_materialized: true,
    kernel_submitted: true,
    kernel_decision: 'ALLOW',
    execution_authority_verified: true,
    journal_posted: true,
    evidence_sealed: true,
    ...overrides,
  });
}

describe('ReyBeam Wave 2 settlement path validation', () => {
  it('accepts a canonical Kernel → Execution Authority → ledger attempt', () => {
    assert.equal(validateWave2SettlementAttempt(attempt()), null);
  });

  it('rejects a non-canonical settlement path id', () => {
    const violation = validateWave2SettlementAttempt(
      attempt({ path_id: 'reybeam/direct-ledger-bypass' }),
    );
    assert.ok(violation);
    assert.equal(violation.code, 'NON_CANONICAL_SETTLEMENT_PATH');
  });

  it('rejects a journal post without a materialized ActionIntent', () => {
    const violation = validateWave2SettlementAttempt(
      attempt({ intent_materialized: false }),
    );
    assert.ok(violation);
    assert.equal(violation.code, 'SETTLEMENT_WITHOUT_INTENT');
  });

  it('rejects a journal post without Kernel ALLOW', () => {
    const violation = validateWave2SettlementAttempt(
      attempt({ kernel_decision: 'BLOCK' }),
    );
    assert.ok(violation);
    assert.equal(violation.code, 'JOURNAL_WITHOUT_KERNEL_ALLOW');
  });

  it('rejects a journal post when Execution Authority was not verified', () => {
    const violation = validateWave2SettlementAttempt(
      attempt({ execution_authority_verified: false }),
    );
    assert.ok(violation);
    assert.equal(violation.code, 'JOURNAL_WITHOUT_EXECUTION_AUTHORITY');
  });

  it('treats HOLD, BLOCK, DEFER, and REQUIRE_MANUAL_REVIEW as non-settling decisions', () => {
    for (const decision of ['HOLD', 'BLOCK', 'DEFER', 'REQUIRE_MANUAL_REVIEW'] as const) {
      assert.equal(kernelDecisionSettlesNothing(decision), true);
      const violation = validateWave2SettlementAttempt(
        attempt({ kernel_decision: decision, journal_posted: true }),
      );
      assert.ok(violation);
      assert.equal(violation.code, 'JOURNAL_WITHOUT_KERNEL_ALLOW');
    }
  });
});