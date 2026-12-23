import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { fitBridging } from '../src/verification/bridging.ts';
import {
  buildWave6ReferenceScenario,
  WAVE6_BRIDGED_CLAIM,
  WAVE6_FIXTURE_BEACON,
  WAVE6_INTERCEPT_FLOOR,
  WAVE6_REFERENCE_BRIDGED_INTERCEPT_MIN,
  WAVE6_PARTISAN_A_CLAIMS,
} from '../src/verification/fixtures/wave6-reference.ts';
import { q } from '../src/verification/fixed.ts';
import {
  claimIntercept,
  countCoreRatings,
  fitCoreBridging,
  foldBridgingModel,
  mergedFoldedModel,
  recordGenesisCoreList,
  selectTrustedCoreMembership,
} from '../src/verification/trusted-core.ts';

describe('wave6 trusted core / fold-in', () => {
  const scenario = buildWave6ReferenceScenario();
  const coreSet = new Set(scenario.coreMembers);

  it('reference scenario intercepts for partisan vs bridged claim', () => {
    const coreWeights = new Map<string, bigint>();
    for (const v of scenario.coreMembers) {
      coreWeights.set(v, scenario.stakeByVoter.get(v)!);
    }
    const membership = selectTrustedCoreMembership({
      epoch: 'e1',
      weights: coreWeights,
    });
    assert.equal(membership.members.length, scenario.coreMembers.length);
    const coreModel = fitCoreBridging(scenario.ratings, coreSet, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
    const folded = foldBridgingModel(coreModel, scenario.ratings, coreSet);
    const merged = mergedFoldedModel(folded);
    for (const c of WAVE6_PARTISAN_A_CLAIMS) {
      const n = countCoreRatings(scenario.ratings, coreSet, c);
      const intercept = claimIntercept(coreModel, c, n)!;
      assert.ok(intercept < WAVE6_REFERENCE_BRIDGED_INTERCEPT_MIN, `expected low intercept on ${c}`);
    }
    const bridgedN = countCoreRatings(scenario.ratings, coreSet, WAVE6_BRIDGED_CLAIM);
    const bridgedIntercept = claimIntercept(coreModel, WAVE6_BRIDGED_CLAIM, bridgedN)!;
    assert.ok(bridgedIntercept >= WAVE6_REFERENCE_BRIDGED_INTERCEPT_MIN);
    assert.ok((merged.bC.get(WAVE6_BRIDGED_CLAIM) ?? 0n) >= WAVE6_REFERENCE_BRIDGED_INTERCEPT_MIN);
  });

  it('claim with too few core ratings has no intercept', () => {
    const coreModel = fitBridging([], WAVE6_FIXTURE_BEACON);
    assert.equal(claimIntercept(coreModel, 'sparse', 3, 7), null);
  });

  it('genesis bootstrap list needs two approvers', () => {
    assert.throws(() => recordGenesisCoreList([], ['only-one']));
    const list = recordGenesisCoreList(scenario.coreMembers.slice(0, 2), ['gov-a', 'gov-b']);
    assert.equal(list.approvers.length, 2);
  });

  it('membership digest replays', () => {
    const m1 = selectTrustedCoreMembership({ epoch: 'e1', weights: scenario.stakeByVoter });
    const m2 = selectTrustedCoreMembership({ epoch: 'e1', weights: scenario.stakeByVoter });
    assert.equal(m1.membershipDigest, m2.membershipDigest);
  });
});