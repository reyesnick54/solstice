/**
 * SFF3-059 CI regression — bounded in-process suites only.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runAtlasSuite } from '../performance/sff3/suites/atlas.ts';
import { runPrismSuite } from '../performance/sff3/suites/prism.ts';
import { verifyFinancialInvariantsUnderLoad } from '../performance/sff3/lib/invariants.ts';

describe('SFF3-059 performance regression (ci envelopes)', () => {
  it('financial invariants hold', () => {
    const inv = verifyFinancialInvariantsUnderLoad();
    assert.equal(inv.ok, true);
  });

  it('ATLAS sync p99 stays within generous CI envelope', async () => {
    const result = await runAtlasSuite('ci');
    const sync = result.cases.find((c) => c.name === 'account_state_sync');
    assert.ok(sync);
    const latency = sync!.latency as { p99Ms: number };
    assert.ok(latency.p99Ms < 2_000, `p99 ${latency.p99Ms}ms`);
  });

  it('PRISM route optimization p99 stays within generous CI envelope', async () => {
    const result = await runPrismSuite('ci');
    const route = result.cases.find((c) => c.name === 'route_optimization');
    assert.ok(route);
    const latency = route!.latency as { p99Ms: number };
    assert.ok(latency.p99Ms < 2_000, `p99 ${latency.p99Ms}ms`);
  });
});