/**
 * Differentially private testimony aggregate release (P10.7).
 * Reuses Wave 7 sampleDiscreteLaplace and SkyReyDpBudgetLedger.
 */

import type { UtcInstant } from '@solstice/domain';

import {
  dpSeedCommitment,
  epsilonToQ32Ceil,
  sampleDiscreteLaplace,
  type RationalEpsilon,
} from '../../privacy/dp.ts';
import { SkyReyDpBudgetLedger, type DpBudgetScope } from '../../privacy/dp-budget.ts';
import { DetRng } from '../../verification/fixed.ts';
import type { TestimonyPlaintext } from '../plaintext.ts';

import { applyContributionBounding, cellKeyId, type TestimonyReleaseCellKey } from './bounding.ts';
import {
  TESTIMONY_DP_DATASET_ID,
  TESTIMONY_RELEASE_DELTA,
  TESTIMONY_RELEASE_EPSILON,
  TESTIMONY_RELEASE_EPSILON_CELL,
  TESTIMONY_RELEASE_EPSILON_YEAR_Q32,
  TESTIMONY_RELEASE_K_THRESHOLD,
  TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS,
  TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T,
  TESTIMONY_RELEASE_QUERY_VERSION,
} from './params.ts';
import {
  sealTestimonyAggregateRelease,
  type TestimonyAggregateReleaseV1,
  type TestimonyCellOutcome,
} from './schema.ts';

export type TestimonyDpReleaseInput = Readonly<{
  readonly queryId: string;
  readonly yearEpochId: string;
  readonly releasedAtUtc: UtcInstant;
  readonly plaintexts: readonly TestimonyPlaintext[];
  readonly dpSeed: Uint8Array;
  readonly ledger: SkyReyDpBudgetLedger;
  readonly custodianDecisionDigests: readonly string[];
  readonly epsilonPerRelease?: RationalEpsilon;
  readonly epsilonPerCell?: RationalEpsilon;
}>;

export type TestimonyDpReleaseResult =
  | Readonly<{ ok: true; release: TestimonyAggregateReleaseV1; budgetEventDigest: string }>
  | Readonly<{ ok: false; code: 'BUDGET_REFUSED' | 'BAD_SEED'; message: string }>;

function testimonyDpParams() {
  return Object.freeze({
    parameterSetId: 'skyrey.testimony.dp.release.v1',
    defaultEpsilonLimitQ32: TESTIMONY_RELEASE_EPSILON_YEAR_Q32,
    lifetimeEpsilonLimitQ32: TESTIMONY_RELEASE_EPSILON_YEAR_Q32,
    maxReleasesPerEpoch: 64,
    suppressionThresholdK: 0,
    noiseEngine: 'EXACT_DISCRETE_LAPLACE_CKS2020',
  });
}

export function buildTestimonyDpBudgetScope(queryId: string, yearEpochId: string): DpBudgetScope {
  return Object.freeze({
    datasetId: TESTIMONY_DP_DATASET_ID,
    purposeId: queryId,
    epochId: yearEpochId,
  });
}

/**
 * Commit noise seed before counts are derived (public commitment only).
 */
export function commitTestimonyDpSeed(dpSeed: Uint8Array): string {
  return dpSeedCommitment(dpSeed);
}

export function buildTestimonyDpRelease(input: TestimonyDpReleaseInput): TestimonyDpReleaseResult {
  if (input.dpSeed.length !== 32) {
    return { ok: false, code: 'BAD_SEED', message: 'DP seed must be 32 bytes' };
  }

  const epsilonRelease = input.epsilonPerRelease ?? TESTIMONY_RELEASE_EPSILON;
  const epsilonCell = input.epsilonPerCell ?? TESTIMONY_RELEASE_EPSILON_CELL;
  const params = testimonyDpParams();

  const scope = buildTestimonyDpBudgetScope(input.queryId, input.yearEpochId);
  const releaseId = `testimony.release.${input.queryId}.${input.yearEpochId}`;
  const epsilonDeltaQ32 = epsilonToQ32Ceil(epsilonRelease);
  const head = input.ledger.head(scope);
  const lifetime = input.ledger.lifetimeHead({ datasetId: scope.datasetId, purposeId: scope.purposeId });
  if (BigInt(head.epsilonConsumedQ32) + epsilonDeltaQ32 > params.defaultEpsilonLimitQ32) {
    return { ok: false, code: 'BUDGET_REFUSED', message: 'annual ε budget exhausted (pre-noise)' };
  }
  if (lifetime + epsilonDeltaQ32 > params.lifetimeEpsilonLimitQ32) {
    return { ok: false, code: 'BUDGET_REFUSED', message: 'lifetime ε budget exhausted (pre-noise)' };
  }

  const seedCommitment = commitTestimonyDpSeed(input.dpSeed);
  const bounded = applyContributionBounding(input.plaintexts);

  const budgetConsume = input.ledger.consume({
    scope,
    releaseId,
    epsilonDeltaQ32,
    queryClass: 'TESTIMONY_AGGREGATE',
    consumedAtUtc: input.releasedAtUtc,
  });
  if (!budgetConsume.ok) {
    return { ok: false, code: 'BUDGET_REFUSED', message: budgetConsume.error.message };
  }
  const budgetEventDigest = budgetConsume.event.eventDigest;

  const threshold = TESTIMONY_RELEASE_K_THRESHOLD + TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T;
  const outcomes: TestimonyCellOutcome[] = [];
  const categoryCodes: string[] = [];
  const regions: string[] = [];
  const months: string[] = [];

  for (let i = 0; i < bounded.cells.length; i += 1) {
    const cell: TestimonyReleaseCellKey = bounded.cells[i]!;
    const trueCount = bounded.counts[i] ?? 0n;
    categoryCodes.push(cell.categoryCode);
    regions.push(cell.regionIso3166_2);
    months.push(cell.monthBucket);

    const rng = new DetRng(
      `sunrey/civic/testimony_dp/${input.queryId}/${cellKeyId(cell)}`,
      input.dpSeed,
    );
    const noise = sampleDiscreteLaplace(rng, epsilonCell);
    const noisy = trueCount + noise;
    if (noisy < threshold) {
      outcomes.push(Object.freeze({ kind: 'SUPPRESSED' }));
    } else {
      outcomes.push(Object.freeze({ kind: 'PUBLISHED', noisyCount: noisy.toString(10) }));
    }
  }

  const body = {
    schemaId: 'cip.testimony.aggregate_release.v1' as const,
    queryId: input.queryId,
    queryVersion: TESTIMONY_RELEASE_QUERY_VERSION,
    categoryCodes: Object.freeze(categoryCodes),
    regionIso3166_2: Object.freeze(regions),
    monthBuckets: Object.freeze(months),
    outcomes: Object.freeze(outcomes),
    epsilonNum: epsilonRelease.num.toString(10),
    epsilonDen: epsilonRelease.den.toString(10),
    deltaNum: TESTIMONY_RELEASE_DELTA.num.toString(10),
    deltaDen: TESTIMONY_RELEASE_DELTA.den.toString(10),
    dpSeedCommitment: seedCommitment,
    dpSeedRevealHex: Buffer.from(input.dpSeed).toString('hex'),
    budgetEventDigest,
    custodianDecisionDigests: Object.freeze([...input.custodianDecisionDigests]),
  };

  const release = sealTestimonyAggregateRelease(body);
  return Object.freeze({ ok: true, release, budgetEventDigest });
}

export function recomputeTestimonyReleaseNoise(input: {
  readonly release: TestimonyAggregateReleaseV1;
  readonly cellIndex: number;
  readonly trueCount: bigint;
}): bigint {
  const seed = Buffer.from(input.release.dpSeedRevealHex, 'hex');
  const cell = Object.freeze({
    categoryCode: input.release.categoryCodes[input.cellIndex]!,
    regionIso3166_2: input.release.regionIso3166_2[input.cellIndex]!,
    monthBucket: input.release.monthBuckets[input.cellIndex]!,
  });
  const epsilonCell: RationalEpsilon = Object.freeze({
    num: BigInt(input.release.epsilonNum),
    den: BigInt(input.release.epsilonDen) * BigInt(TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS),
  });
  const rng = new DetRng(`sunrey/civic/testimony_dp/${input.release.queryId}/${cellKeyId(cell)}`, seed);
  return input.trueCount + sampleDiscreteLaplace(rng, epsilonCell);
}