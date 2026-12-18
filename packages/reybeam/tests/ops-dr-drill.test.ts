import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runReyBeamDisasterRecoveryDrill } from '../src/ops/dr-drill.ts';
import { reybeamKillSwitchCatalogComplete } from '../src/ops/kill-switches.ts';

describe('ReyBeam Wave 5 disaster recovery drill', () => {
  it('restores point-in-time state with durable and ledger invariants intact', async () => {
    const report = await runReyBeamDisasterRecoveryDrill();
    assert.equal(report.result, 'PASS');
    assert.equal(report.durable_invariants_held, true);
    assert.equal(report.ledger_debits_equal_credits, true);
    assert.equal(report.ledger_conservation_held, true);
    assert.equal(report.relational_rows_restored, true);
    assert.equal(report.mailbox_restored, true);
    assert.equal(report.invented_journals, false);
    assert.equal(report.durable_sequence_restored, true);
  });

  it('exposes infrastructure-scoped kill switches independent of agent runtime', () => {
    assert.equal(reybeamKillSwitchCatalogComplete(), true);
  });
});