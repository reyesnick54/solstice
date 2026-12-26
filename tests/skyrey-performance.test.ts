import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  measureSkyreyCivicPerformance,
  SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS,
} from '../packages/civic-integrity/src/assurance/index.ts';

describe('P11.4 SkyRey civic performance qualification (simulation)', () => {
  it('records engineering measurements without claiming an SLA', async () => {
    const first = await measureSkyreyCivicPerformance({ iterations: 3 });
    const second = await measureSkyreyCivicPerformance({ iterations: 3 });
    assert.equal(first.productionSlaClaimed, false);
    assert.equal(first.suite, 'simulation');
    assert.match(first.reportDigest, /^[0-9a-f]{64}$/);
    assert.equal(first.reportDigest, second.reportDigest);
    assert.equal(first.runMetadata, undefined);
  });

  it('meets generous simulation go/no-go ceilings', async () => {
    const report = await measureSkyreyCivicPerformance({ iterations: 5 });
    for (const row of report.goNoGo) {
      assert.equal(row.pass, true, `${row.metric} p99 ${row.observedMs}ms > ${row.thresholdMs}ms`);
    }
    assert.equal(
      report.goNoGo.find((row) => row.metric === 'evidence_rebuild')!.thresholdMs,
      SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS.evidence_rebuild_p99,
    );
  });
});