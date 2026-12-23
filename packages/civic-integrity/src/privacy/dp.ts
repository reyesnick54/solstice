/**
 * Differentially private releases of published aggregates (P7.8).
 *
 * Exact discrete Laplace sampling for a rational epsilon, following Canonne, Kamath and Steinke,
 * "The Discrete Gaussian for Differential Privacy" (2020), Algorithms 1 and 2: only integer arithmetic
 * and uniform integer draws, so there is no floating-point leakage. Randomness comes from a per-epoch
 * secret seed (sealed in dp-seed-store.ts, never from the public beacon) through DetRng, so an auditor
 * holding the seed can reproduce every draw.
 *
 * Cells below k are suppressed before any noise and consume no budget. Every release draws on the
 * per-epoch ledger (dp-budget.ts) and on a lifetime limit per dataset. DP never touches gate decisions,
 * ballots, epoch roots, settlement or emission (I1); those stay exact and public.
 */

import type { UtcInstant } from '@solstice/domain';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { DetRng } from '../verification/fixed.ts';
import type { DpBudgetScope, SkyReyDpBudgetLedger } from './dp-budget.ts';

export type RationalEpsilon = Readonly<{ readonly num: bigint; readonly den: bigint }>;

function assertEpsilon(e: RationalEpsilon): void {
  if (e.num <= 0n || e.den <= 0n) throw new RangeError('epsilon must be a positive rational');
}

/** Bernoulli(num/den) from one uniform draw. */
function bernoulliRational(rng: DetRng, num: bigint, den: bigint): boolean {
  if (num <= 0n) return false;
  if (num >= den) return true;
  return rng.below(den) < num;
}

/** CKS Algorithm 1: Bernoulli(exp(−num/den)) exactly. */
export function bernoulliExpNeg(rng: DetRng, num: bigint, den: bigint): boolean {
  if (num < 0n || den <= 0n) throw new RangeError('bernoulliExpNeg expects num >= 0, den > 0');
  let n = num;
  while (n > den) {
    // exp(−γ) = exp(−1)^floor(γ) · exp(−(γ − floor(γ)))
    if (!bernoulliExpNegAtMostOne(rng, den, den)) return false;
    n -= den;
  }
  return bernoulliExpNegAtMostOne(rng, n, den);
}

function bernoulliExpNegAtMostOne(rng: DetRng, num: bigint, den: bigint): boolean {
  // γ = num/den ∈ [0, 1]: K = 1; while Bernoulli(γ/K) { K += 1 }; return K odd.
  let k = 1n;
  while (bernoulliRational(rng, num, den * k)) k += 1n;
  return k % 2n === 1n;
}

/**
 * CKS Algorithm 2: discrete Laplace with scale t/s, P(x) ∝ exp(−|x|·s/t). For sensitivity 1 and
 * epsilon = num/den the scale is 1/epsilon = den/num, so t = den and s = num.
 */
export function sampleDiscreteLaplace(rng: DetRng, epsilon: RationalEpsilon): bigint {
  assertEpsilon(epsilon);
  const t = epsilon.den;
  const s = epsilon.num;
  for (;;) {
    const u = rng.below(t);
    if (!bernoulliExpNeg(rng, u, t)) continue;
    let v = 0n;
    while (bernoulliExpNeg(rng, 1n, 1n)) v += 1n;
    const x = u + t * v;
    const y = x / s;
    const negative = rng.below(2n) === 1n;
    if (negative && y === 0n) continue;
    return negative ? -y : y;
  }
}

/** Budget accounting rounds epsilon up, so the ledger never under-counts what a release spent. */
export function epsilonToQ32Ceil(epsilon: RationalEpsilon): bigint {
  assertEpsilon(epsilon);
  return (epsilon.num * (1n << 32n) + epsilon.den - 1n) / epsilon.den;
}

export type DpReleaseParameterSet = Readonly<{
  readonly parameterSetId: string;
  /** Cells with a true count below this are suppressed before noise and spend no budget. */
  readonly suppressBelowCount: bigint;
  /** Lifetime epsilon per dataset across all epochs, Q32.32. */
  readonly lifetimeEpsilonLimitQ32: bigint;
}>;

export const SKYREY_DP_RELEASE_PARAMS_TESTNET_V1: DpReleaseParameterSet = Object.freeze({
  parameterSetId: 'skyrey.privacy.dp.release.testnet.v1',
  suppressBelowCount: 10n,
  lifetimeEpsilonLimitQ32: 20n << 32n,
});

export function dpSeedCommitment(seed: Uint8Array): string {
  if (seed.length !== 32) throw new TypeError('DP epoch seed must be 32 bytes');
  return civicDomainDigest('sunrey/civic/dp_epoch_seed/v1', seed);
}

export type DpReleaseRecordV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.dp_release.v1';
  readonly scope: DpBudgetScope;
  readonly releaseId: string;
  readonly cellKey: string;
  /** Absent for a suppressed cell; the true count is never published. */
  readonly noisyCount: string | null;
  readonly suppressed: boolean;
  readonly epsilonNum: string;
  readonly epsilonDen: string;
  readonly seedCommitment: string;
  readonly releasedAtUtc: string;
  readonly recordDigest: string;
}>;

export type DpReleaseResult =
  | Readonly<{ ok: true; release: DpReleaseRecordV1 }>
  | Readonly<{ ok: false; code: 'EPOCH_BUDGET_REFUSED' | 'LIFETIME_BUDGET_REFUSED'; message: string }>;

/** Per-dataset lifetime epsilon tracker (append-only). */
export class DpLifetimeBudget {
  private readonly spent = new Map<string, bigint>();
  private readonly params: DpReleaseParameterSet;
  constructor(params: DpReleaseParameterSet = SKYREY_DP_RELEASE_PARAMS_TESTNET_V1) {
    this.params = params;
  }
  canSpend(datasetId: string, q32: bigint): boolean {
    return (this.spent.get(datasetId) ?? 0n) + q32 <= this.params.lifetimeEpsilonLimitQ32;
  }
  spend(datasetId: string, q32: bigint): void {
    this.spent.set(datasetId, (this.spent.get(datasetId) ?? 0n) + q32);
  }
  spentQ32(datasetId: string): bigint {
    return this.spent.get(datasetId) ?? 0n;
  }
}

/** Release one count cell: suppress small cells, else spend budget and add exact discrete Laplace noise. */
export function releaseCount(input: {
  readonly ledger: SkyReyDpBudgetLedger;
  readonly lifetime: DpLifetimeBudget;
  readonly params?: DpReleaseParameterSet;
  readonly scope: DpBudgetScope;
  readonly releaseId: string;
  readonly cellKey: string;
  readonly trueCount: bigint;
  readonly epsilon: RationalEpsilon;
  readonly epochSeed: Uint8Array;
  readonly releasedAtUtc: UtcInstant;
}): DpReleaseResult {
  const params = input.params ?? SKYREY_DP_RELEASE_PARAMS_TESTNET_V1;
  const at = requireCanonicalCegUtcInstant(input.releasedAtUtc);
  const seedCommitment = dpSeedCommitment(input.epochSeed);
  const seal = (noisyCount: string | null, suppressed: boolean): DpReleaseRecordV1 => {
    const body = {
      schemaVersion: 'cip.privacy.dp_release.v1' as const,
      scope: Object.freeze({ ...input.scope }),
      releaseId: input.releaseId,
      cellKey: input.cellKey,
      noisyCount,
      suppressed,
      epsilonNum: input.epsilon.num.toString(10),
      epsilonDen: input.epsilon.den.toString(10),
      seedCommitment,
      releasedAtUtc: at,
    };
    return Object.freeze({ ...body, recordDigest: civicRecordDigest('sunrey/civic/dp_release/v1', body) });
  };
  if (input.trueCount < params.suppressBelowCount) {
    return { ok: true, release: seal(null, true) };
  }
  const q32 = epsilonToQ32Ceil(input.epsilon);
  if (!input.lifetime.canSpend(input.scope.datasetId, q32)) {
    return { ok: false, code: 'LIFETIME_BUDGET_REFUSED', message: `lifetime epsilon exhausted for ${input.scope.datasetId}` };
  }
  const consumed = input.ledger.consume({
    scope: input.scope,
    releaseId: input.releaseId,
    epsilonDeltaQ32: q32,
    queryClass: 'COUNT',
    consumedAtUtc: input.releasedAtUtc,
  });
  if (!consumed.ok) return { ok: false, code: 'EPOCH_BUDGET_REFUSED', message: consumed.error.message };
  input.lifetime.spend(input.scope.datasetId, q32);
  const rng = new DetRng(`sunrey/civic/dp_noise/${input.scope.datasetId}/${input.releaseId}/${input.cellKey}`, input.epochSeed);
  const noisy = input.trueCount + sampleDiscreteLaplace(rng, input.epsilon);
  return { ok: true, release: seal(noisy.toString(10), false) };
}
