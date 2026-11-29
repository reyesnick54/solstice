/**
 * SFF3-058 acceptance — Distributed Systems Resilience, Chaos Testing and Disaster Recovery.
 */

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import {
  SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY,
  buildSff3058ResilienceQualificationReport,
  runIntegratedRecoveryExercises,
  runSandboxChaosSuite,
} from '../packages/sovereign-financial-fabric/src/resilience/index.ts';
import { runAtlasSettlementChaosSuite } from '../packages/payments/src/atlas/settlement-resilience/chaos.ts';
import { runCrossRailChaosSuite } from '../packages/payments/src/prism-cross-rail-settlement/chaos.ts';
import { runChaosRecoverySuite } from '../packages/sunrey-chain/src/sync/chaos.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-058 acceptance — resilience and disaster recovery', () => {
  it('1. simulation posture and canonical documentation', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY.productionActivated, false);
    assert.equal(existsSync(join(ROOT, 'docs/operations/sff3-058-resilience-disaster-recovery.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/architecture/chunks/sff3-058-resilience-disaster-recovery.json')), true);
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-058_RESILIENCE_DISASTER_RECOVERY_REPORT.md')),
      true,
    );
  });

  it('2. sandbox chaos framework', async () => {
    const sandbox = await runSandboxChaosSuite();
    assert.equal(sandbox.allPassed, true);
    assert.equal(sandbox.authorizedEnvironmentOnly, true);
  });

  it('3. delegated ATLAS, PRISM, and blockchain chaos suites', async () => {
    const atlas = await runAtlasSettlementChaosSuite();
    const crossRail = await runCrossRailChaosSuite();
    const chain = runChaosRecoverySuite();
    assert.equal(atlas.allPassed, true);
    assert.equal(crossRail.allPassed, true);
    assert.equal(chain.ok, true);
  });

  it('4. integrated recovery exercises A–D', async () => {
    const exercises = await runIntegratedRecoveryExercises();
    assert.equal(exercises.allPassed, true);
    assert.equal(exercises.scenarios.length, 4);
    for (const scenario of exercises.scenarios) {
      assert.equal(scenario.duplicateFinancialEffects, 0);
      assert.equal(scenario.nativeConservationIntact, true);
    }
  });

  it('5. qualification report and release gate', async () => {
    const atlas = await runAtlasSettlementChaosSuite();
    const crossRail = await runCrossRailChaosSuite();
    const chain = runChaosRecoverySuite();
    const report = await buildSff3058ResilienceQualificationReport(ROOT, {
      atlasSettlementAllPassed: atlas.allPassed,
      crossRailAllPassed: crossRail.allPassed,
      blockchainSyncOk: chain.ok,
    });
    assert.equal(report.reference, 'SFF3-058');
    assert.equal(report.releaseQualificationBlocked, false);
    assert.equal(report.metrics.duplicateFinancialEffects, 0);
    assert.ok(report.unresolvedLimitations.length > 0);
    assert.equal(report.infrastructure.hetznerSimulationOnly, true);
  });
});