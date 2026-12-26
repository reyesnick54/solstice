import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { SkyReyDpBudgetLedger } from '../src/privacy/dp-budget.ts';
import { dpSeedCommitment } from '../src/privacy/dp.ts';
import { encodeTestimonyCellPayload } from '../src/testimony/plaintext/cell-payload.ts';
import { buildTestimonyDpRelease } from '../src/testimony/release/dp-release.ts';
import {
  TESTIMONY_DP_DATASET_ID,
  TESTIMONY_RELEASE_EPSILON_YEAR_Q32,
  TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS,
} from '../src/testimony/release/params.ts';

const NOW = asUtcInstant('2026-07-01T00:00:00.000Z');
const MONTH = '2026-06';
const REGION = 'US-CA';
const CATEGORY = 'RIGHT_OF_REPLY';
const QUERY = 'cip.testimony.query.threat.t6';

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
  return createHash('sha256').update(`wave10-threat-t6:${run}`).digest();
}

describe('wave10-threat-t6-reidentification', () => {
  it('keeps small true counts suppressed over seeded DP release runs', () => {
    let published = 0;
    for (let run = 0; run < 2_000; run += 1) {
      const ledger = testimonyDpLedger();
      const built = buildTestimonyDpRelease({
        queryId: QUERY,
        yearEpochId: '2026',
        releasedAtUtc: NOW,
        plaintexts: cellPlaintexts(1, run),
        dpSeed: dpSeed(run),
        ledger,
        custodianDecisionDigests: Object.freeze(['custodian.decision.threat.t6']),
      });
      assert.equal(built.ok, true);
      if (!built.ok) continue;
      assert.ok(built.release.dpSeedCommitment.length > 0);
      assert.equal(built.release.dpSeedCommitment, dpSeedCommitment(dpSeed(run)));
      const anyPublished = built.release.outcomes.some((o) => o.kind === 'PUBLISHED');
      if (anyPublished) published += 1;
    }
    assert.equal(published, 0);
    assert.ok(TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS >= 3);
    assert.ok(TESTIMONY_DP_DATASET_ID.length > 0);
  });
});