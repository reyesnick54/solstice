/**
 * Wave 11 / P11.4 — SkyRey performance suite: PERF_SMOKE stays inside its budgets, optimisations leave
 * outputs byte-identical, and the targets file and report agree with the suite.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  runSkyreyPerformanceSuite,
  runSkyreyPerfWorkload,
  SKYREY_PERF_TARGETS,
  syntheticIntegrityExportLines,
} from '../packages/civic-integrity/src/assurance/performance.ts';
import { rebuildAsOf, rebuildAsOfFromLines } from '../packages/civic-integrity/src/verifiers/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('P11.4 SkyRey performance', () => {
  it('PERF_SMOKE runs every measured target within budget and is deterministic', async () => {
    const first = await runSkyreyPerformanceSuite('PERF_SMOKE');
    const second = await runSkyreyPerformanceSuite('PERF_SMOKE');
    assert.equal(first.productionSlaClaimed, false);
    assert.equal(first.reportDigest, second.reportDigest);
    for (const row of first.targets) {
      if (row.status === 'MEASURED') {
        assert.ok(row.operations > 0, row.targetId);
        assert.equal(first.runMetadata.withinBudget[row.targetId], true, `${row.targetId} over budget`);
        assert.match(row.outputDigest ?? '', /^[0-9a-f]{64}$/);
      } else {
        assert.ok(row.notMeasuredReason, row.targetId);
      }
    }
  });

  it('streaming rebuildAsOf gives the same result as the whole-text path', () => {
    for (const n of [0, 1, 7, 250]) {
      const lines = [...syntheticIntegrityExportLines(n)];
      assert.deepEqual(rebuildAsOfFromLines(syntheticIntegrityExportLines(n)), rebuildAsOf(lines.join('\n')), `n=${n}`);
      // Failure ordering is the same too: incomplete beats a bad digest.
      const tampered = lines.slice(0, -1).map((line, i) => (i === 1 ? line.replace('perf.authority.0', 'perf.authority.X') : line));
      assert.deepEqual(rebuildAsOfFromLines(tampered), rebuildAsOf(tampered.join('\n')), `tampered n=${n}`);
    }
  });

  it('workload outputs are byte-identical across runs', async () => {
    for (const id of ['export_rebuild_as_of', 'wise_split', 'testimony_seal_split', 'claim_engine_batch']) {
      assert.equal(await runSkyreyPerfWorkload(id, 20), await runSkyreyPerfWorkload(id, 20), id);
    }
  });

  it('the targets file and the report agree with the suite', () => {
    const file = JSON.parse(readFileSync(join(ROOT, 'docs/assurance/skyrey-performance-targets.json'), 'utf8')) as {
      targets: { targetId: string; fullScaleOperations: number; fullScaleBudgetMs: number; status: string }[];
    };
    assert.deepEqual(
      file.targets.map((t) => [t.targetId, t.fullScaleOperations, t.fullScaleBudgetMs, t.status]),
      SKYREY_PERF_TARGETS.map((t) => [t.targetId, t.fullScaleOperations, t.fullScaleBudgetMs, t.status]),
    );
    const report = readFileSync(join(ROOT, 'docs/assurance/skyrey-performance.md'), 'utf8');
    for (const t of SKYREY_PERF_TARGETS.filter((row) => row.status === 'MEASURED')) {
      assert.ok(report.includes(`\`${t.targetId}\``), `report missing ${t.targetId}`);
    }
  });
});
