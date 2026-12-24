/**
 * Per-commitment Commitment–Conduct Gap estimators (P8.4).
 *
 * g_c ∈ [0, 1], 0 = commitment fully met. Two seeded estimators:
 *
 * - BAYES_C2G_V1 (CIP specification, layer L4):
 *   OCCURRENCE: f ~ Beta(α0 + Σ w·s, β0 + Σ w·(1 − s)).
 *   QUANTITY:   μ ~ Normal(m, σ²), σ = s0·τ/√W, worked in ratio space r = μ/τ.
 *               FLOOR f = clip(r, 0, 1); CEILING f = 1 when r ≤ 1, else clip(1/r, 0, 1).
 *   g = 1 − f, N draws.
 * - BOOTSTRAP_C2G_V1 (reference algorithm A9):
 *   point g from the weighted mean; B resamples of the eligible observations with replacement.
 *
 * Integer and Q32.32 only. Every draw is a pure function of (inputs, seed).
 */

import { createHash } from 'node:crypto';

import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import type { PredicateDirection, PredicateEvaluationKind } from '../graph/predicates/catalog-v2.ts';
import { DetRng, ONE, qdiv, qsqrt } from '../verification/fixed.ts';
import type { CommitmentEvidenceSummary } from './evaluate.ts';
import { clipQ32 } from './math.ts';
import { sampleBetaQ32, sampleNormalQ32 } from './math/samplers.ts';
import { percentileFromSorted } from './percentiles.ts';

export type C2gEstimator = 'BAYES_C2G_V1' | 'BOOTSTRAP_C2G_V1';

export const C2G_SEED_DOMAIN = 'sunrey/civic/c2g_seed/v1' as const;
export const C2G_BAYES_RNG_TAG = 'sunrey/civic/c2g-bayes/v1' as const;
export const C2G_BOOTSTRAP_RNG_TAG = 'sunrey/civic/c2g-bootstrap/v1' as const;

export type C2gObservation = Readonly<{
  /** Evidence weight in Q32 (board-approved weight for the observation's evidence state). */
  readonly weightQ32: bigint;
  /** QUANTITY: observed cumulative value in the commitment's unit (minor units). */
  readonly valueMinor?: bigint;
  /** OCCURRENCE: 1 when the committed act occurred by the deadline, else 0. */
  readonly s?: 0 | 1;
}>;

export type C2gCommitmentInput = Readonly<{
  readonly commitmentNodeId: string;
  readonly direction: PredicateDirection;
  readonly kind: PredicateEvaluationKind;
  /** Target τ in the commitment's unit; must be positive. */
  readonly tau: bigint;
  readonly due: boolean;
  readonly observations: readonly C2gObservation[];
}>;

export type BayesC2gParameters = Readonly<{
  readonly alpha0Q32: bigint;
  readonly beta0Q32: bigint;
  /** Scale as a fraction of τ, Q32 (default 0.10). */
  readonly s0Q32: bigint;
  readonly drawCount: number;
}>;

export type BootstrapC2gParameters = Readonly<{
  readonly bootstrapB: number;
}>;

export type C2gParameters = Readonly<{
  readonly estimator: C2gEstimator;
  /** Minimum total evidence weight W_min (Q32). */
  readonly wMinQ32: bigint;
  readonly bayes: BayesC2gParameters;
  readonly bootstrap: BootstrapC2gParameters;
}>;

export type CommitmentGapState = 'MEASURED' | 'INSUFFICIENT_EVIDENCE' | 'NOT_DUE';

export type CommitmentGapResult = Readonly<{
  readonly commitmentNodeId: string;
  readonly estimator: C2gEstimator;
  readonly state: CommitmentGapState;
  readonly totalWeightQ32: bigint;
  readonly p05Q32: bigint | null;
  readonly p50Q32: bigint | null;
  readonly p95Q32: bigint | null;
  readonly drawCount: number;
  readonly seedDigest: string;
  readonly drawsDigest: string | null;
}>;

export type CommitmentGapComputation = Readonly<{
  readonly result: CommitmentGapResult;
  /** Draws are kept in memory for domain aggregation; only their digest is ever persisted. */
  readonly draws: readonly bigint[] | null;
}>;

export const DEFAULT_BAYES_C2G_PARAMETERS: BayesC2gParameters = Object.freeze({
  alpha0Q32: ONE,
  beta0Q32: ONE,
  s0Q32: qdiv(1n, 10n),
  drawCount: 100_000,
});

export const DEFAULT_BOOTSTRAP_C2G_PARAMETERS: BootstrapC2gParameters = Object.freeze({
  bootstrapB: 2_000,
});

export type C2gSeedInput = Readonly<{
  readonly subjectNodeId: string;
  readonly domainId: string;
  readonly commitmentNodeId: string;
  readonly lensVersionDigest: string;
  readonly asOf: string;
  readonly graphSnapshotDigest: string;
}>;

/** seed = civicDomainDigest('sunrey/civic/c2g_seed/v1', subject, domain, commitment, lens, asOf, snapshot). */
export function c2gSeed(input: C2gSeedInput): string {
  const payload = Buffer.concat([
    encodeString(input.subjectNodeId),
    encodeString(input.domainId),
    encodeString(input.commitmentNodeId),
    encodeString(input.lensVersionDigest),
    encodeString(input.asOf),
    encodeString(input.graphSnapshotDigest),
  ]);
  return civicDomainDigest(C2G_SEED_DOMAIN, payload);
}

function seedBytes(seedHex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/.test(seedHex)) {
    throw new TypeError('c2g seed must be a 64-char lowercase hex digest');
  }
  return Uint8Array.from(Buffer.from(seedHex, 'hex'));
}

function sortAsc(draws: bigint[]): bigint[] {
  return draws.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function digestDraws(sortedDraws: readonly bigint[]): string {
  const h = createHash('sha256');
  h.update(encodeU64(BigInt(sortedDraws.length)));
  for (const d of sortedDraws) {
    h.update(encodeU64(d < 0n ? 0n : d));
  }
  return h.digest('hex');
}

function totalWeight(input: C2gCommitmentInput): bigint {
  let w = 0n;
  for (const o of input.observations) {
    if (o.weightQ32 > 0n) {
      w += o.weightQ32;
    }
  }
  return w;
}

function positive(input: C2gCommitmentInput): readonly C2gObservation[] {
  return input.observations.filter((o) => o.weightQ32 > 0n);
}

/** Fulfilment f in Q32 from a ratio r = observed / τ (Q32), honouring direction. */
export function fulfilmentFromRatioQ32(direction: PredicateDirection, ratioQ32: bigint): bigint {
  if (direction === 'FLOOR') {
    return clipQ32(ratioQ32);
  }
  if (ratioQ32 <= ONE) {
    return ONE;
  }
  return clipQ32(qdiv(ONE, ratioQ32));
}

/** Point gap of one observed value (direction-aware), Q32. */
export function pointGapQ32(direction: PredicateDirection, tau: bigint, observedMinor: bigint): bigint {
  if (tau <= 0n) {
    throw new RangeError('commitment target tau must be positive');
  }
  const ratio = observedMinor <= 0n ? 0n : qdiv(observedMinor, tau);
  return ONE - fulfilmentFromRatioQ32(direction, ratio);
}

/** Weighted mean of observed values, floor(Σ w·x / Σ w), exact integers. */
export function weightedMeanMinor(observations: readonly C2gObservation[]): bigint {
  let num = 0n;
  let den = 0n;
  for (const o of observations) {
    if (o.weightQ32 <= 0n || o.valueMinor === undefined) {
      continue;
    }
    num += o.weightQ32 * o.valueMinor;
    den += o.weightQ32;
  }
  if (den === 0n) {
    throw new RangeError('weighted mean requires positive total weight');
  }
  const q = num / den;
  return num % den !== 0n && num < 0n ? q - 1n : q;
}

function bayesDraws(input: C2gCommitmentInput, params: BayesC2gParameters, rng: DetRng): bigint[] {
  const obs = positive(input);
  const w = totalWeight(input);
  const draws: bigint[] = [];
  if (input.kind === 'OCCURRENCE') {
    let succ = 0n;
    let fail = 0n;
    for (const o of obs) {
      if (o.s === 1) {
        succ += o.weightQ32;
      } else {
        fail += o.weightQ32;
      }
    }
    const alpha = params.alpha0Q32 + succ;
    const beta = params.beta0Q32 + fail;
    for (let i = 0; i < params.drawCount; i++) {
      draws.push(ONE - sampleBetaQ32(rng, alpha, beta));
    }
    return draws;
  }
  const m = weightedMeanMinor(obs);
  const meanRatio = m <= 0n ? 0n : qdiv(m, input.tau);
  // σ/τ = s0 / √W (W in Q32 so qsqrt keeps Q32 scale).
  const sigmaRatio = qdiv(params.s0Q32, qsqrt(w));
  const sd = sigmaRatio > 0n ? sigmaRatio : 1n;
  for (let i = 0; i < params.drawCount; i++) {
    const mu = sampleNormalQ32(rng, meanRatio, sd);
    const ratio = mu < 0n ? 0n : mu;
    draws.push(ONE - fulfilmentFromRatioQ32(input.direction, ratio));
  }
  return draws;
}

function bootstrapPointGap(input: C2gCommitmentInput, sample: readonly C2gObservation[]): bigint {
  let num = 0n;
  let den = 0n;
  for (const o of sample) {
    if (o.weightQ32 <= 0n) {
      continue;
    }
    const x = input.kind === 'OCCURRENCE' ? BigInt(o.s ?? 0) : (o.valueMinor ?? 0n);
    num += o.weightQ32 * x;
    den += o.weightQ32;
  }
  if (den === 0n) {
    return ONE;
  }
  const tau = input.kind === 'OCCURRENCE' ? 1n : input.tau;
  if (input.direction === 'FLOOR' || input.kind === 'OCCURRENCE') {
    // g = 1 − min(1, Σw·x / (Σw·τ))
    const ratio = qdiv(num, den * tau);
    return ONE - (ratio > ONE ? ONE : ratio);
  }
  // CEILING: g = 1 − min(1, τ / m), g = 0 when m ≤ τ.
  const meanRatio = qdiv(num, den * tau);
  return ONE - fulfilmentFromRatioQ32('CEILING', meanRatio);
}

function bootstrapDraws(input: C2gCommitmentInput, params: BootstrapC2gParameters, rng: DetRng): bigint[] {
  const obs = positive(input);
  const n = BigInt(obs.length);
  const draws: bigint[] = [];
  for (let b = 0; b < params.bootstrapB; b++) {
    const sample: C2gObservation[] = [];
    for (let i = 0; i < obs.length; i++) {
      sample.push(obs[Number(rng.below(n))]!);
    }
    draws.push(bootstrapPointGap(input, sample));
  }
  return draws;
}

/** Bootstrap point estimate (A9) over all eligible observations. */
export function bootstrapPointEstimateQ32(input: C2gCommitmentInput): bigint {
  return bootstrapPointGap(input, positive(input));
}

export function computeCommitmentGap(
  input: C2gCommitmentInput,
  params: C2gParameters,
  seedHex: string,
): CommitmentGapComputation {
  if (input.tau <= 0n) {
    throw new RangeError('commitment target tau must be positive (refused at registration)');
  }
  const w = totalWeight(input);
  const drawCount = params.estimator === 'BAYES_C2G_V1' ? params.bayes.drawCount : params.bootstrap.bootstrapB;
  const empty = (state: CommitmentGapState): CommitmentGapComputation =>
    Object.freeze({
      result: Object.freeze({
        commitmentNodeId: input.commitmentNodeId,
        estimator: params.estimator,
        state,
        totalWeightQ32: w,
        p05Q32: null,
        p50Q32: null,
        p95Q32: null,
        drawCount,
        seedDigest: seedHex,
        drawsDigest: null,
      }),
      draws: null,
    });
  if (!input.due) {
    return empty('NOT_DUE');
  }
  if (w === 0n || w < params.wMinQ32 || positive(input).length === 0) {
    return empty('INSUFFICIENT_EVIDENCE');
  }
  if (drawCount <= 0) {
    throw new RangeError('drawCount must be positive');
  }
  const draws =
    params.estimator === 'BAYES_C2G_V1'
      ? bayesDraws(input, params.bayes, new DetRng(C2G_BAYES_RNG_TAG, seedBytes(seedHex)))
      : bootstrapDraws(input, params.bootstrap, new DetRng(C2G_BOOTSTRAP_RNG_TAG, seedBytes(seedHex)));
  const unsorted = Object.freeze([...draws]);
  const sorted = sortAsc(draws);
  return Object.freeze({
    result: Object.freeze({
      commitmentNodeId: input.commitmentNodeId,
      estimator: params.estimator,
      state: 'MEASURED',
      totalWeightQ32: w,
      p05Q32: percentileFromSorted(sorted, 5),
      p50Q32: percentileFromSorted(sorted, 50),
      p95Q32: percentileFromSorted(sorted, 95),
      drawCount,
      seedDigest: seedHex,
      drawsDigest: digestDraws(sorted),
    }),
    // Unsorted, in draw order, so draw j lines up across commitments for domain aggregation.
    draws: unsorted,
  });
}

/** Adapter from a P8.2 CommitmentEvidenceSummary (only ELIGIBLE, non-HELD observations count). */
export function c2gInputFromSummary(summary: CommitmentEvidenceSummary): C2gCommitmentInput {
  const observations: C2gObservation[] = [];
  for (const row of summary.observations) {
    if (row.eligibility !== 'ELIGIBLE' || row.evidenceState === 'HELD' || row.weight <= 0n) {
      continue;
    }
    observations.push(
      Object.freeze({
        weightQ32: row.weight,
        ...(row.valueMinor !== undefined ? { valueMinor: row.valueMinor } : {}),
        ...(row.s !== undefined ? { s: row.s } : {}),
      }),
    );
  }
  return Object.freeze({
    commitmentNodeId: summary.commitmentNodeId,
    direction: summary.direction,
    kind: summary.kind,
    tau: summary.tau,
    due: summary.state !== 'NOT_DUE',
    observations: Object.freeze(observations),
  });
}

/** Draw-wise domain aggregate G_j = Σ ω_c·g_c,j / Σ ω_c (Q32, exact floor). */
export function aggregateDomainDraws(
  perCommitment: readonly Readonly<{ readonly draws: readonly bigint[]; readonly omegaQ32: bigint }>[],
): bigint[] {
  if (perCommitment.length === 0) {
    throw new RangeError('aggregateDomainDraws requires at least one commitment');
  }
  const n = perCommitment[0]!.draws.length;
  let omegaTotal = 0n;
  for (const row of perCommitment) {
    if (row.draws.length !== n) {
      throw new RangeError('all commitments in a domain must use the same draw count');
    }
    if (row.omegaQ32 <= 0n) {
      throw new RangeError('commitment weights must be positive');
    }
    omegaTotal += row.omegaQ32;
  }
  const out: bigint[] = [];
  for (let j = 0; j < n; j++) {
    let num = 0n;
    for (const row of perCommitment) {
      num += row.omegaQ32 * row.draws[j]!;
    }
    out.push(num / omegaTotal);
  }
  return out;
}
