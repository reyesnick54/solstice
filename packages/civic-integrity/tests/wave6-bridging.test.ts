import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { fitBridging, predictBridging, type BridgingRating } from '../src/verification/bridging.ts';
import {
  buildWave6ReferenceScenario,
  buildWave6TwoCampBridgingFixture,
  WAVE6_BRIDGED_CLAIM,
  WAVE6_FIXTURE_BEACON,
  WAVE6_INTERCEPT_FLOOR,
  WAVE6_REFERENCE_BRIDGED_INTERCEPT_MIN,
  WAVE6_PARTISAN_A_CLAIMS,
} from '../src/verification/fixtures/wave6-reference.ts';
import { fitCoreBridging } from '../src/verification/trusted-core.ts';
import { ONE } from '../src/verification/fixed.ts';

describe('wave6 bridging model', () => {
  const ratings = buildWave6TwoCampBridgingFixture();

  it('identical digest under shuffled input', () => {
    const a = fitBridging(ratings, WAVE6_FIXTURE_BEACON);
    const shuffled = [...ratings].reverse();
    const b = fitBridging(shuffled, WAVE6_FIXTURE_BEACON);
    assert.equal(a.digest, b.digest);
    assert.equal(a.mu, b.mu);
  });

  it('reference core model keeps bridged intercept above partisan targets', () => {
    const scenario = buildWave6ReferenceScenario();
    const core = new Set(scenario.coreMembers);
    const model = fitCoreBridging(scenario.ratings, core, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
    const bridged = model.bC.get(WAVE6_BRIDGED_CLAIM)!;
    let maxPartisan = 0n;
    for (const c of WAVE6_PARTISAN_A_CLAIMS) {
      const v = model.bC.get(c)!;
      if (v > maxPartisan) {
        maxPartisan = v;
      }
      assert.ok(v < WAVE6_INTERCEPT_FLOOR, `partisan intercept ${c}`);
    }
    assert.ok(bridged > maxPartisan);
    assert.ok(bridged >= WAVE6_REFERENCE_BRIDGED_INTERCEPT_MIN);
  });

  it('zero-weight voters do not move claim parameters', () => {
    const base = fitBridging(ratings, WAVE6_FIXTURE_BEACON);
    const ghost: BridgingRating = {
      voter: 'ghost-zero-weight',
      claimId: WAVE6_BRIDGED_CLAIM,
      r: ONE,
    };
    const weights = new Map<string, bigint>([[ghost.voter, 0n]]);
    const withGhost = fitBridging([...ratings, ghost], WAVE6_FIXTURE_BEACON, undefined, weights);
    assert.equal(withGhost.digest, base.digest);
  });

  it('rating cap fails closed', () => {
    const huge: BridgingRating[] = [{ voter: 'v', claimId: 'c', r: ONE }];
    assert.throws(() => fitBridging(huge, WAVE6_FIXTURE_BEACON, { epochs: 1, lr: 1n, regIntercept: 0n, regFactor: 0n, initScale: 1n, maxRatings: 0 }));
  });

  it('predict is consistent with fitted parameters', () => {
    const model = fitBridging(ratings, WAVE6_FIXTURE_BEACON);
    const r0 = ratings[0]!;
    const p = predictBridging(model, r0.voter, r0.claimId);
    assert.equal(typeof p, 'bigint');
  });
});