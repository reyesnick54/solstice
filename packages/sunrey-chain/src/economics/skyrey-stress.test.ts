import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runSkyReyStressLab } from './skyrey-stress.ts';

describe('SkyRey stress lab', () => {
  it('runs qualification scenarios', () => {
    const results = runSkyReyStressLab();
    assert.ok(results.length >= 5);
    for (const row of results) {
      assert.equal(row.ok, true, `${row.label}: ${row.detail}`);
    }
  });
});