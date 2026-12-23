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
  TrustedCoreLedger,
} from '../src/verification/trusted-core.ts';

describe('wave6 trusted core / fold-in', () => {
  const scenario = buildWave6ReferenceScenario();
  const coreSet = new Set(scenario.coreMembers);

  it('reference scenario intercepts for partisan vs bridged claim', () => {
    const membership = selectTrustedCoreMembership({ epoch: 'e1', counters: scenario.countersByVoter });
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

  it('membership digest replays and excludes accounts below the threshold or minimum total', () => {
    const m1 = selectTrustedCoreMembership({ epoch: 'e1', counters: scenario.countersByVoter });
    const m2 = selectTrustedCoreMembership({ epoch: 'e1', counters: scenario.countersByVoter });
    assert.equal(m1.membershipDigest, m2.membershipDigest);
    assert.deepEqual([...m1.members], [...scenario.coreMembers].sort());
    for (const b of scenario.brigadeMembers) {
      assert.ok(!m1.members.includes(b), 'brigade never qualifies');
    }
    const highButFew = new Map(scenario.countersByVoter);
    highButFew.set('ver.newcomer.perfect', { correct: 10n, total: 10n });
    const m3 = selectTrustedCoreMembership({ epoch: 'e1', counters: highButFew });
    assert.ok(!m3.members.includes('ver.newcomer.perfect'), 'needs minCoreTotal resolved answers');
  });

  it('promotion happens only at an epoch boundary', () => {
    const ledger = new TrustedCoreLedger();
    const counters = new Map(scenario.countersByVoter);
    const e1 = ledger.sealEpoch({ epoch: 'e1', counters });
    counters.set('ver.promoted', { correct: 60n, total: 60n });
    assert.throws(() => ledger.sealEpoch({ epoch: 'e1', counters }), /already sealed/);
    assert.ok(!ledger.membershipFor('e1')!.members.includes('ver.promoted'));
    const e2 = ledger.sealEpoch({ epoch: 'e2', counters });
    assert.ok(e2.members.includes('ver.promoted'));
    assert.ok(!e1.members.includes('ver.promoted'));
  });

  it('genesis bootstrap list is used until enough verifiers qualify, then retires', () => {
    const genesis = recordGenesisCoreList(['ver.genesis.a', 'ver.genesis.b'], ['gov-a', 'gov-b']);
    const few = new Map([...scenario.countersByVoter].slice(0, 5));
    const boot = selectTrustedCoreMembership({ epoch: 'e1', counters: few, genesis });
    assert.equal(boot.genesisRetired, false);
    assert.ok(boot.members.includes('ver.genesis.a'));
    const full = selectTrustedCoreMembership({ epoch: 'e2', counters: scenario.countersByVoter, genesis });
    assert.equal(full.genesisRetired, true);
    assert.ok(!full.members.includes('ver.genesis.a'));
  });
});
