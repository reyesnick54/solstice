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
import { DEFAULT_COLLUSION_PARAMS, detectCollusionAndCapInfluence } from '../src/verification/collusion.ts';
import type { BridgingRating } from '../src/verification/bridging.ts';
import { fitBridging } from '../src/verification/bridging.ts';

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

  it('clusters all brigade members and flags partisan claims', () => {
    const result = detectUnit();
    const brigadeSet = new Set(unit.brigade);
    const brigadeCluster = result.clusters.find(
      (cluster) => cluster.length === brigadeSet.size && cluster.every((v) => brigadeSet.has(v)),
    );
    assert.ok(brigadeCluster, 'all brigade members share one collusion cluster');
    for (const cluster of result.clusters) {
      for (const member of cluster) {
        if (unit.honest.includes(member)) {
          assert.fail(`honest verifier must not appear in a collusion cluster: ${member}`);
        }
      }
    }
    const partisanClaims = WAVE6_PARTISAN_A_CLAIMS;
    const extra: BridgingRating[] = [];
    for (const v of unit.brigade) {
      for (const c of partisanClaims) {
        extra.push({ voter: v, claimId: c, r: ONE });
      }
    }
    for (const v of unit.honest.slice(0, 8)) {
      extra.push({ voter: v, claimId: WAVE6_BRIDGED_CLAIM, r: ONE });
    }
    const ratings = [...unit.ratings, ...extra];
    const model = fitBridging(ratings, WAVE6_FIXTURE_BEACON);
    const flagged = detectCollusionAndCapInfluence({
      model,
      ratings,
      stakeByVoter: unit.stakeByVoter,
      issuerByVoter: unit.issuerByVoter,
    });
    for (const c of partisanClaims) {
      assert.equal(flagged.coordinationFlags.get(c), true);
    }
    assert.ok(flagged.coordinationFlags.get(WAVE6_BRIDGED_CLAIM) !== true);
  });

  it('capped groups hold at most gamma (and iota) of total', () => {
    const result = detectUnit();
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
      const iss = unit.issuerByVoter.get(v)!;
      byIssuer.set(iss, (byIssuer.get(iss) ?? 0n) + w);
    }
    for (const sum of byIssuer.values()) {
      assert.ok(sum <= qmul(params.iota, total));
    }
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