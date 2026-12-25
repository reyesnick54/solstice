import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertTestimonyVaultSimulationPosture,
  TESTIMONY_VAULT_PLANE_ENABLED,
} from '../src/testimony/posture.ts';
import { createDeterministicRandomBytesForTest } from '../src/testimony/fixtures/deterministic-random.ts';

describe('Wave 10 P10.1 testimony foundation', () => {
  it('keeps testimony plane compile-time disabled', () => {
    assert.equal(TESTIMONY_VAULT_PLANE_ENABLED, false);
    assert.doesNotThrow(() => assertTestimonyVaultSimulationPosture({}));
  });

  it('deterministic random bytes fixture is stable', () => {
    const rng = createDeterministicRandomBytesForTest(new Uint8Array([1, 2, 3]));
    const a = rng.randomBytes(32);
    const b = rng.randomBytes(32);
    assert.notDeepEqual(a, b);
    const rng2 = createDeterministicRandomBytesForTest(new Uint8Array([1, 2, 3]));
    assert.deepEqual(rng2.randomBytes(32), a);
  });
});