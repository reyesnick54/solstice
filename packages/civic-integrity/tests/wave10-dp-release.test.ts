import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { dpSeedCommitment } from '../src/privacy/dp.ts';
import { SkyReyDpBudgetLedger } from '../src/privacy/dp-budget.ts';
import { encodeTestimonyCellPayload } from '../src/testimony/plaintext/cell-payload.ts';
import {
  TESTIMONY_RELEASE_DELTA,
  TESTIMONY_RELEASE_EPSILON_CELL,
  TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T,
  TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS,
} from '../src/testimony/release/params.ts';
import { applyContributionBounding } from '../src/testimony/release/bounding.ts';
import { computeNoiseThresholdT } from '../src/testimony/release/threshold.ts';
import {
  buildTestimonyDpRelease,
  commitTestimonyDpSeed,
  recomputeTestimonyReleaseNoise,
} from '../src/testimony/release/dp-release.ts';
import {
  sealTestimonyAggregateRelease,
  validateTestimonyAggregateRelease,
} from '../src/testimony/release/schema.ts';
import {
  emptyTestimonyPublicationStore,
  finalizeTestimonyReleasePublication,
  intakeTestimonyAggregateRelease,
  proposeTestimonyReleaseClaim,
  submitTestimonyReleaseForVerification,
} from '../src/testimony/release/publication.ts';
import { TESTIMONY_RELEASE_EPSILON_YEAR_Q32, TESTIMONY_DP_DATASET_ID } from '../src/testimony/release/params.ts';

const NOW = asUtcInstant('2026-07-01T00:00:00.000Z');
const MONTH = '2026-06';
const REGION = 'US-CA';
const CATEGORY = 'RIGHT_OF_REPLY';
const QUERY = 'cip.testimony.query.fixture.v1';

function testimonyDpLedger(): SkyReyDpBudgetLedger {
  return new SkyReyDpBudgetLedger({
    parameterSetId: 'skyrey.testimony.dp.ledger.fixture',
    defaultEpsilonLimitQ32: TESTIMONY_RELEASE_EPSILON_YEAR_Q32,
    lifetimeEpsilonLimitQ32: TESTIMONY_RELEASE_EPSILON_YEAR_Q32,
    maxReleasesPerEpoch: 64,
    suppressionThresholdK: 0,
    noiseEngine: 'EXACT_DISCRETE_LAPLACE_CKS2020',
  });
}

function cellPlaintexts(count: number, seed: number) {
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const token = `wt_${createHash('sha256').update(`${seed}:${i}`).digest('hex').slice(0, 32)}`;
    rows.push(
      encodeTestimonyCellPayload({
        categoryCode: CATEGORY,
        regionIso3166_2: REGION,
        monthBucket: MONTH,
        witnessToken: token,
      }),
    );
  }
  return rows;
}

function dpSeed(run: number): Uint8Array {
  return createHash('sha256').update(`wave10-dp-release-seed:${run}`).digest();
}

describe('P10.7 testimony DP release', () => {
  it('pins T from exact rational tail computation', () => {
    const computed = computeNoiseThresholdT(TESTIMONY_RELEASE_EPSILON_CELL, TESTIMONY_RELEASE_DELTA);
    assert.equal(computed, TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T);
    assert.equal(computed, 40n);
  });

  it('suppresses small true counts over 10_000 seeded runs', () => {
    for (const trueCount of [0, 5, 19, 20]) {
      let published = 0;
      for (let run = 0; run < 10_000; run += 1) {
        const ledger = testimonyDpLedger();
        const built = buildTestimonyDpRelease({
          queryId: QUERY,
          yearEpochId: '2026',
          releasedAtUtc: NOW,
          plaintexts: cellPlaintexts(trueCount, run),
          dpSeed: dpSeed(run),
          ledger,
          custodianDecisionDigests: Object.freeze(['custodian.decision.fixture']),
        });
        assert.equal(built.ok, true);
        if (!built.ok) continue;
        const anyPublished = built.release.outcomes.some((o) => o.kind === 'PUBLISHED');
        if (anyPublished) published += 1;
      }
      assert.equal(published, 0, `trueCount=${trueCount} should stay suppressed`);
    }
  });

  it('keeps empirical publish rate for true-count-19 below δ', () => {
    let published = 0;
    const runs = 10_000;
    for (let run = 0; run < runs; run += 1) {
      const ledger = testimonyDpLedger();
      const built = buildTestimonyDpRelease({
        queryId: QUERY,
        yearEpochId: '2026',
        releasedAtUtc: NOW,
        plaintexts: cellPlaintexts(19, run + 99_000),
        dpSeed: dpSeed(run + 500_000),
        ledger,
        custodianDecisionDigests: Object.freeze(['custodian.decision.fixture']),
      });
      assert.equal(built.ok, true);
      if (!built.ok) continue;
      if (built.release.outcomes.some((o) => o.kind === 'PUBLISHED')) published += 1;
    }
    assert.ok(published / runs < 0.000001, `publish rate ${published}/${runs} exceeds δ`);
  });

  it('bounds a witness to three cells when listed in four', () => {
    const token = 'wt_aaaabbbbccccddddeeeeffff00001111';
    const cells = [
      ['US-CA', 'CAT_A'],
      ['US-NY', 'CAT_B'],
      ['CA-ON', 'CAT_C'],
      ['GB-ENG', 'CAT_D'],
    ] as const;
    const plaintexts = cells.map(([region, category]) =>
      encodeTestimonyCellPayload({
        categoryCode: category,
        regionIso3166_2: region,
        monthBucket: MONTH,
        witnessToken: token,
      }),
    );
    const bounded = applyContributionBounding(plaintexts, TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS);
    const total = bounded.counts.reduce((acc, c) => acc + c, 0n);
    assert.equal(total, 3n);
    assert.equal(bounded.cells.length, 3);
  });

  it('refuses annual budget exhaustion before sampling noise', () => {
    const ledger = testimonyDpLedger();
    for (let i = 0; i < 4; i += 1) {
      const ok = buildTestimonyDpRelease({
        queryId: QUERY,
        yearEpochId: '2026',
        releasedAtUtc: NOW,
        plaintexts: cellPlaintexts(25, i),
        dpSeed: dpSeed(i),
        ledger,
        custodianDecisionDigests: Object.freeze(['custodian.decision.fixture']),
      });
      assert.equal(ok.ok, true);
    }
    const refused = buildTestimonyDpRelease({
      queryId: QUERY,
      yearEpochId: '2026',
      releasedAtUtc: NOW,
      plaintexts: cellPlaintexts(25, 99),
      dpSeed: dpSeed(99),
      ledger,
      custodianDecisionDigests: Object.freeze(['custodian.decision.fixture']),
    });
    assert.equal(refused.ok, false);
    if (refused.ok) return;
    assert.equal(refused.code, 'BUDGET_REFUSED');
  });

  it('verifies seed commitment and recomputes noise from revealed seed', () => {
    const ledger = testimonyDpLedger();
    const seed = dpSeed(42);
    const plaintexts = cellPlaintexts(60, 42);
    const built = buildTestimonyDpRelease({
      queryId: QUERY,
      yearEpochId: '2026',
      releasedAtUtc: NOW,
      plaintexts,
      dpSeed: seed,
      ledger,
      custodianDecisionDigests: Object.freeze(['custodian.decision.fixture']),
    });
    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.equal(built.release.dpSeedCommitment, commitTestimonyDpSeed(seed));
    assert.equal(built.release.dpSeedCommitment, dpSeedCommitment(seed));
    const idx = 0;
    const recomputed = recomputeTestimonyReleaseNoise({
      release: built.release,
      cellIndex: idx,
      trueCount: BigInt(plaintexts.length),
    });
    const outcome = built.release.outcomes[idx];
    if (outcome?.kind === 'PUBLISHED') {
      assert.equal(outcome.noisyCount, recomputed.toString(10));
    }
  });

  it('rejects free-text fields and district-level region codes', () => {
    const ledger = testimonyDpLedger();
    const built = buildTestimonyDpRelease({
      queryId: QUERY,
      yearEpochId: '2026',
      releasedAtUtc: NOW,
      plaintexts: cellPlaintexts(30, 7),
      dpSeed: dpSeed(7),
      ledger,
      custodianDecisionDigests: Object.freeze(['custodian.decision.fixture']),
    });
    assert.equal(built.ok, true);
    if (!built.ok) return;
    const withNotes = { ...built.release, narrative: 'forbidden' };
    assert.equal(validateTestimonyAggregateRelease(withNotes).ok, false);

    const { releaseDigest: _omitDigest, ...releaseBody } = built.release;
    const fineRegion = sealTestimonyAggregateRelease({
      ...releaseBody,
      regionIso3166_2: Object.freeze(['US-CA-SF']),
    });
    assert.equal(validateTestimonyAggregateRelease(fineRegion).ok, false);
  });

  it('never publishes when the gate rejects; anchors when accepted', () => {
    const clock = new FrozenClock(NOW);
    const store = emptyTestimonyPublicationStore(clock);
    const ledger = testimonyDpLedger();
    const built = buildTestimonyDpRelease({
      queryId: QUERY,
      yearEpochId: '2026',
      releasedAtUtc: NOW,
      plaintexts: cellPlaintexts(80, 1),
      dpSeed: dpSeed(1),
      ledger,
      custodianDecisionDigests: Object.freeze(['c1', 'c2', 'c3']),
    });
    assert.equal(built.ok, true);
    if (!built.ok) return;

    const intake = intakeTestimonyAggregateRelease({
      claimId: 'cip.claim.testimony.release.rejected',
      subjectId: 'inst.alpina.finance',
      release: built.release,
      proposedAt: NOW,
    });
    assert.equal(intake.ok, true);

    const proposedRejected = proposeTestimonyReleaseClaim({
      claimId: 'cip.claim.testimony.release.rejected',
      subjectId: 'inst.alpina.finance',
      proposedAt: NOW,
    });
    const verifyingRejected = submitTestimonyReleaseForVerification(proposedRejected, NOW);
    finalizeTestimonyReleasePublication({
      claim: verifyingRejected,
      release: built.release,
      gateAccepted: false,
      recordedAt: NOW,
      store,
    });
    assert.equal(store.publishedReleaseDigests.length, 0);
    assert.equal(store.anchorDigests.length, 0);
    assert.ok(store.rejectedReleaseDigests.includes(built.release.releaseDigest));

    const store2 = emptyTestimonyPublicationStore(clock);
    const proposedAccepted = proposeTestimonyReleaseClaim({
      claimId: 'cip.claim.testimony.release.accepted',
      subjectId: 'inst.alpina.finance',
      proposedAt: NOW,
    });
    const verifyingAccepted = submitTestimonyReleaseForVerification(proposedAccepted, NOW);
    const final = finalizeTestimonyReleasePublication({
      claim: verifyingAccepted,
      release: built.release,
      gateAccepted: true,
      recordedAt: NOW,
      store: store2,
    });
    assert.equal(final.status, 'CORROBORATED');
    assert.equal(store2.publishedReleaseDigests.length, 1);
    assert.equal(store2.anchorDigests.length, 1);
    assert.equal(
      store2.vault.list().some((r) => r.kind === 'cip.testimony.aggregate_release.v1'),
      true,
    );
    void TESTIMONY_DP_DATASET_ID;
  });
});