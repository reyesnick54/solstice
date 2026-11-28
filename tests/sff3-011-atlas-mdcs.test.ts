import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { ENVIRONMENT, LIVE_BANKING_RAILS } from '../packages/config/src/flags.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import {
  ATLAS_MDCS_SIM_NOW,
  HTTP_ACCEPTANCE_IS_NOT_SETTLEMENT,
  runMdcsSimulationSuite,
  SETTLEMENT_INSTRUCTION_LIFECYCLE,
} from '../packages/treasury/src/atlas/mdcs/index.ts';

describe('SFF3-011 acceptance — ATLAS MDCS', () => {
  it('simulation posture and live execution remain disabled', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_BANKING_RAILS, false);
    assert.equal(HTTP_ACCEPTANCE_IS_NOT_SETTLEMENT, true);
    assert.ok(SETTLEMENT_INSTRUCTION_LIFECYCLE.includes('COMPENSATED'));
  });

  it('executes simulation scenarios A–G with evidence sealing', async () => {
    const clock = new FrozenClock(ATLAS_MDCS_SIM_NOW);
    const evidence = new EvidenceVault(clock);
    const reports = await runMdcsSimulationSuite(clock, evidence);
    assert.equal(reports.length, 7);
    const byId = Object.fromEntries(reports.map((r) => [r.scenarioId, r.lifecycleState]));
    assert.equal(byId.A, 'FINALIZED');
    assert.equal(byId.B, 'FINALIZED');
    assert.equal(byId.C, 'FINALIZED');
    assert.equal(byId.D, 'FINALIZED');
    assert.equal(byId.E, 'PARTIALLY_SETTLED');
    assert.equal(byId.F, 'PENDING_FINALITY');
    assert.equal(byId.G, 'CANCELLED');
    assert.ok(evidence.list().some((row) => row.kind === 'ATLAS_MDCS_SETTLEMENT'));
  });
});