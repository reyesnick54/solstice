#!/usr/bin/env node
/**
 * SFF3-058 — sandbox chaos and resilience qualification (simulation only).
 */
import { spawnSync } from 'node:child_process';
import { ENVIRONMENT } from '../../packages/config/src/flags.ts';
import { buildSff3058ResilienceQualificationReport } from '../../packages/sovereign-financial-fabric/src/resilience/index.ts';
import { runAtlasSettlementChaosSuite } from '../../packages/payments/src/atlas/settlement-resilience/chaos.ts';
import { runCrossRailChaosSuite } from '../../packages/payments/src/prism-cross-rail-settlement/chaos.ts';
import { runChaosRecoverySuite } from '../../packages/sunrey-chain/src/sync/chaos.ts';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

if (ENVIRONMENT !== 'simulation') {
  console.error('[chaos:sff3-058] refused — ENVIRONMENT must be simulation');
  process.exit(1);
}

const atlas = await runAtlasSettlementChaosSuite();
const crossRail = await runCrossRailChaosSuite();
const chain = runChaosRecoverySuite();

const report = await buildSff3058ResilienceQualificationReport(ROOT, {
  atlasSettlementAllPassed: atlas.allPassed,
  crossRailAllPassed: crossRail.allPassed,
  blockchainSyncOk: chain.ok,
});

console.log(
  JSON.stringify(
    {
      scenario: 'sff3-058-resilience',
      status: report.releaseQualificationBlocked ? 'TARGET_NOT_MET' : 'TARGET_MET',
      releaseSha: report.releaseSha,
      sandboxChaos: report.sandboxChaos.allPassed,
      integrated: report.integratedExercises.allPassed,
      atlas: atlas.allPassed,
      crossRail: crossRail.allPassed,
      chain: chain.ok,
    },
    null,
    2,
  ),
);

const test = spawnSync(
  'node',
  ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', '--test', 'tests/sff3-058-resilience-disaster-recovery.test.ts'],
  { cwd: ROOT, stdio: 'inherit' },
);

process.exit(report.releaseQualificationBlocked || test.status !== 0 ? 1 : 0);