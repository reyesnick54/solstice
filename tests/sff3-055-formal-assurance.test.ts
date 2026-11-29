/**
 * SFF3-055 acceptance — formal verification of monetary conservation and settlement invariants.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import { Money } from '../packages/money/src/money.ts';
import { assertBalanced } from '../packages/ledger/src/invariants.ts';
import type { ProposedPosting } from '../packages/ledger/src/types.ts';
import {
  SFF3_FORMAL_ASSURANCE_CAPABILITY,
  buildFormalAssuranceReport,
  loadSff3InvariantRegistry,
  runAllSff3FormalModelChecks,
} from '../packages/sovereign-financial-fabric/src/formal-assurance/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-055 acceptance — formal assurance', () => {
  it('1. simulation posture and canonical artifacts', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_FORMAL_ASSURANCE_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_FORMAL_ASSURANCE_CAPABILITY.notWholeSystemVerification, true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-055-formal-assurance.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-055_FORMAL_ASSURANCE_REPORT.md')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'packages/sovereign-financial-fabric/src/formal-assurance/index.ts')),
      true,
    );
    assert.equal(existsSync(join(ROOT, 'packages/sff3-formal-assurance')), false);
    assert.equal(existsSync(join(ROOT, 'packages/formal-assurance')), false);
  });

  it('2. critical monetary invariants are defined and bounded-checked', () => {
    const registry = loadSff3InvariantRegistry();
    const ids = new Set(registry.invariants.map((row) => row.invariantId));
    assert.ok(ids.has('SFF3-INV-MON-001'));
    assert.ok(ids.has('SFF3-INV-LED-001'));
    assert.ok(ids.has('SFF3-INV-RES-001'));
    assert.ok(ids.has('SFF3-INV-SET-001'));
    assert.ok(ids.has('SFF3-INV-AGT-001'));
    const checks = runAllSff3FormalModelChecks();
    assert.ok(checks.every((c) => c.result === 'VERIFIED_WITHIN_MODEL_BOUNDS'));
  });

  it('3. ledger conservation conformance', () => {
    const postings: ProposedPosting[] = [
      { accountId: 'a1', direction: 'DEBIT', amount: Money.fromMinorUnits(100n, 'USD') },
      { accountId: 'a2', direction: 'CREDIT', amount: Money.fromMinorUnits(100n, 'USD') },
    ];
    const row = assertBalanced(postings);
    assert.equal(row.totalScaled, 100n);
  });

  it('4. formal assurance report qualification', () => {
    const report = buildFormalAssuranceReport('2026-01-01T00:00:00Z');
    assert.equal(report.reference, 'SFF3-055');
    assert.equal(report.releaseQualificationBlocked, false);
    assert.ok(
      report.rows.every((row) => row.classification !== 'failed' && row.classification !== 'blocked'),
    );
  });
});