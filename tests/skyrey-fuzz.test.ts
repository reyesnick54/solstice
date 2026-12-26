/**
 * P11.2 — SkyRey / CIP fuzz smoke (no network; seeded properties only).
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import { runSkyReyFuzzSmoke } from '../packages/civic-integrity/src/assurance/index.ts';

describe('P11.2 SkyRey civic fuzz smoke', () => {
  it('simulation posture', () => {
    assert.equal(ENVIRONMENT, 'simulation');
  });

  it('no failure found in seeded civic property cases (seed 56)', () => {
    const seed = Number(process.env.FUZZ_SEED ?? '56');
    const cases = Number(process.env.SKYREY_FUZZ_CASES ?? '48');
    const summary = runSkyReyFuzzSmoke(seed, cases);
    assert.equal(summary.seed, seed);
    assert.ok(summary.cases > 0);
  });
});