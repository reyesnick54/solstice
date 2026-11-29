import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  SFF3_FORMAL_ASSURANCE_CAPABILITY,
  buildFormalAssuranceInventory,
  buildFormalAssuranceReport,
  loadSff3InvariantRegistry,
  runAllSff3FormalModelChecks,
  runNativeBalancePropertySequences,
  runSettlementReplayPropertySequences,
} from './index.ts';
import { createSff3RuntimeInvariantMonitor } from './monitor.ts';
import { counterexampleFromModelFailure } from './counterexample.ts';

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const REPO_ROOT = join(PKG_ROOT, '../..');

describe('SFF3-055 formal assurance', () => {
  it('loads canonical invariant registry', () => {
    const registry = loadSff3InvariantRegistry();
    assert.equal(registry.reference, 'SFF3-055');
    assert.equal(registry.notWholeSystemVerification, true);
    assert.ok(registry.invariants.length >= 10);
  });

  it('model-checks high-risk state machines within stated bounds', () => {
    const results = runAllSff3FormalModelChecks();
    assert.equal(results.length, 7);
    assert.ok(results.every((row) => row.result === 'VERIFIED_WITHIN_MODEL_BOUNDS'));
  });

  it('runs property sequences without conservation violations', () => {
    runNativeBalancePropertySequences(300, 0x055);
    runSettlementReplayPropertySequences(150, 0x0551);
  });

  it('records runtime violations without mutating accounting', () => {
    const monitor = createSff3RuntimeInvariantMonitor();
    const event = monitor.recordViolation('2026-01-01T00:00:00Z', {
      invariantId: 'SFF3-INV-MON-001',
      initialState: 'test',
      inputSequence: ['a'],
      violatingTransition: 't',
      expectedProperty: 'p',
      actualOutcome: 'COUNTEREXAMPLE_FOUND',
      implementationRef: 'test',
      reproduction: 'test',
    });
    assert.equal(event.accountingMutated, false);
    assert.equal(monitor.violations.length, 1);
    const sample = runAllSff3FormalModelChecks()[0]!;
    const cex = counterexampleFromModelFailure('SFF3-INV-MON-001', sample, 'model');
    assert.ok(cex.reproduction.includes('sff3-formal-assurance-check'));
  });

  it('formal assurance report does not claim whole-system proof', () => {
    const report = buildFormalAssuranceReport('2026-01-01T00:00:00Z');
    assert.equal(report.notWholeSystemVerification, true);
    assert.equal(report.releaseQualificationBlocked, false);
    assert.ok(report.rows.length >= 10);
  });

  it('inventory references existing assurance artifacts', () => {
    const inventory = buildFormalAssuranceInventory();
    assert.ok(inventory.some((row) => row.artifact.includes('sunrey-chain/src/formal')));
    assert.ok(inventory.some((row) => row.artifact.includes('ledger/src/invariants')));
  });

  it('ships TLA reference specs and CI check script', () => {
    assert.equal(SFF3_FORMAL_ASSURANCE_CAPABILITY.reference, 'SFF3-055');
    assert.equal(existsSync(join(PKG_ROOT, 'formal/tla/Sff3FinancialReservation.tla')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'scripts/sff3-formal-assurance-check.mjs')), true);
  });
});