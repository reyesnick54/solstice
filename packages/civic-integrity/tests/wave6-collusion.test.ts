import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildWave6CollusionUnitFixture } from '../src/verification/fixtures/wave6-collusion-unit.ts';
import {
  buildWave6ReferenceScenario,
  WAVE6_BRIDGED_CLAIM,
  WAVE6_FIXTURE_BEACON,
  WAVE6_PARTISAN_A_CLAIMS,
} from '../src/verification/fixtures/wave6-reference.ts';
import { ONE, q, qmul } from '../src/verification/fixed.ts';
import { applyInfluenceCaps, DEFAULT_COLLUSION_PARAMS, detectCollusionAndCapInfluence } from '../src/verification/collusion.ts';
import type { BridgingRating } from '../src/verification/bridging.ts';
import { fitBridging } from '../src/verification/bridging.ts';
import { fitCoreBridging, foldBridgingModel, mergedFoldedModel } from '../src/verification/trusted-core.ts';
import { WAVE6_BRIGADE_PRIVATE_CLAIMS, WAVE6_INTERCEPT_FLOOR } from '../src/verification/fixtures/wave6-reference.ts';

describe('wave6 collusion detection and caps', () => {
  const unit = buildWave6CollusionUnitFixture();
  const scenario = buildWave6ReferenceScenario();

  function detectUnit() {
    return detectCollusionAndCapInfluence({
      model: unit.model,
      ratings: unit.ratings,
      stakeByVoter: unit.stakeByVoter,
      issuerByVoter: unit.issuerByVoter,
    });
  }

  it('reference scenario: folded model clusters the whole brigade and no honest verifier', () => {
    const core = new Set(scenario.coreMembers);
    const coreModel = fitCoreBridging(scenario.ratings, core, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
    const folded = mergedFoldedModel(foldBridgingModel(coreModel, scenario.ratings, core));
    const result = detectCollusionAndCapInfluence({
      model: folded,
      ratings: scenario.ratings,
      stakeByVoter: scenario.stakeByVoter,
      issuerByVoter: scenario.issuerByVoter,
    });
    const brigade = new Set(scenario.brigadeMembers);
    assert.equal(result.clusters.length, 1);
    assert.equal(result.clusters[0]!.length, brigade.size);
    assert.ok(result.clusters[0]!.every((v) => brigade.has(v)), 'cluster is exactly the brigade');
    for (const c of WAVE6_BRIGADE_PRIVATE_CLAIMS) {
      assert.equal(result.coordinationFlags.get(c), true, `${c} flagged`);
    }
    assert.notEqual(result.coordinationFlags.get(WAVE6_BRIDGED_CLAIM), true, 'bridged claim not flagged');
    // The three target claims are blocked by C4 regardless of flags: their core intercepts stay below beta_plus.
    for (const c of WAVE6_PARTISAN_A_CLAIMS) {
      assert.ok(coreModel.bC.get(c)! < WAVE6_INTERCEPT_FLOOR, `${c} core intercept below beta_plus`);
    }
  });

  it('reference scenario with equal stakes: the brigade support share flags all three target claims', () => {
    const core = new Set(scenario.coreMembers);
    const coreModel = fitCoreBridging(scenario.ratings, core, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
    const folded = mergedFoldedModel(foldBridgingModel(coreModel, scenario.ratings, core));
    const equal = new Map([...scenario.stakeByVoter.keys()].map((v) => [v, ONE] as const));
    const result = detectCollusionAndCapInfluence({
      model: folded,
      ratings: scenario.ratings,
      stakeByVoter: equal,
      issuerByVoter: scenario.issuerByVoter,
    });
    for (const c of WAVE6_PARTISAN_A_CLAIMS) {
      assert.equal(result.coordinationFlags.get(c), true, `${c} flagged`);
    }
  });

  it('capped groups hold at most gamma (and iota) of total', () => {
    const core = new Set(scenario.coreMembers);
    const coreModel = fitCoreBridging(scenario.ratings, core, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
    const folded = mergedFoldedModel(foldBridgingModel(coreModel, scenario.ratings, core));
    const equal = new Map([...scenario.stakeByVoter.keys()].map((v) => [v, ONE] as const));
    const result = detectCollusionAndCapInfluence({
      model: folded,
      ratings: scenario.ratings,
      stakeByVoter: equal,
      issuerByVoter: scenario.issuerByVoter,
    });
    assert.ok(result.clusters.length > 0, 'the cap is exercised on a real cluster');
    const params = DEFAULT_COLLUSION_PARAMS;
    let total = 0n;
    for (const w of result.cappedWeights.values()) {
      total += w;
    }
    for (const cluster of result.clusters) {
      let sum = 0n;
      for (const m of cluster) {
        sum += result.cappedWeights.get(m) ?? 0n;
      }
      assert.ok(sum <= qmul(params.gamma, total));
    }
    const byIssuer = new Map<string, bigint>();
    for (const [v, w] of result.cappedWeights) {
      const iss = scenario.issuerByVoter.get(v)!;
      byIssuer.set(iss, (byIssuer.get(iss) ?? 0n) + w);
    }
    // Three issuers cannot each hold 10%, so the issuer cap is reported as infeasible and skipped.
    assert.equal(result.issuerCapApplied, false);
    if (result.issuerCapApplied) {
      for (const sum of byIssuer.values()) {
        assert.ok(sum <= qmul(params.iota, total));
      }
    }
  });

  it('issuer cap holds for every issuer once there are enough issuers', () => {
    const voters = Array.from({ length: 24 }, (_, i) => `ver.issuer-test.${String(i).padStart(2, '0')}`);
    const weights = new Map(voters.map((v) => [v, ONE] as const));
    const issuerByVoter = new Map(voters.map((v, i) => [v, i < 8 ? 'issuer.big' : `issuer.small.${i}`] as const));
    const result = applyInfluenceCaps({ weights, clusters: [voters.slice(0, 4)], issuerByVoter, gamma: DEFAULT_COLLUSION_PARAMS.gamma, iota: DEFAULT_COLLUSION_PARAMS.iota });
    assert.equal(result.issuerCapApplied, true);
    let total = 0n;
    for (const w of result.capped.values()) total += w;
    const byIssuer = new Map<string, bigint>();
    for (const [v, w] of result.capped) byIssuer.set(issuerByVoter.get(v)!, (byIssuer.get(issuerByVoter.get(v)!) ?? 0n) + w);
    for (const sum of byIssuer.values()) assert.ok(sum <= qmul(DEFAULT_COLLUSION_PARAMS.iota, total));
    let cluster = 0n;
    for (const v of voters.slice(0, 4)) cluster += result.capped.get(v)!;
    assert.ok(cluster <= qmul(DEFAULT_COLLUSION_PARAMS.gamma, total));
  });

  it('identical under shuffled input', () => {
    const a = detectUnit();
    const shuffledRatings = [...unit.ratings];
    for (let i = shuffledRatings.length - 1; i > 0; i -= 1) {
      const j = (i * 17 + 3) % (i + 1);
      const tmp = shuffledRatings[i]!;
      shuffledRatings[i] = shuffledRatings[j]!;
      shuffledRatings[j] = tmp;
    }
    const b = detectCollusionAndCapInfluence({
      model: unit.model,
      ratings: shuffledRatings,
      stakeByVoter: unit.stakeByVoter,
      issuerByVoter: unit.issuerByVoter,
    });
    assert.deepEqual(a.clusters, b.clusters);
    assert.equal(a.recordDigest, b.recordDigest);
  });

  it('honest same-camp voters without correlated surprise are not clustered', () => {
    const honestOnly: BridgingRating[] = [];
    const campA = scenario.coreMembers.slice(0, 15);
    for (const v of campA) {
      honestOnly.push({ voter: v, claimId: 'claim:honest-shared', r: ONE });
    }
    const weights = new Map(campA.map((v) => [v, scenario.stakeByVoter.get(v)!]));
    const issuers = new Map(campA.map((v) => [v, 'issuer:sim:camp-a']));
    const model = fitBridging(honestOnly, WAVE6_FIXTURE_BEACON);
    const result = detectCollusionAndCapInfluence({
      model,
      ratings: honestOnly,
      stakeByVoter: weights,
      issuerByVoter: issuers,
    });
    assert.equal(result.clusters.length, 0);
  });
});