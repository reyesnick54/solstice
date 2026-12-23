/**
 * Discrete Laplace (two-sided geometric) noise for published civic aggregates (Wave 7 P7.8).
 * Rational ε = num/den; Canonne–Kamath–Steinke (2020) G1 − G2 with DetRng (fixed.ts).
 * OpenDP 0.17 cross-check fixtures only — not a runtime dependency (ADR-0054 row 7).
 */

import { createHash } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import type { KeyProvider } from '@solstice/security';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import { DetRng, ONE, floorDiv, q, qmul } from '../verification/fixed.ts';
import type { DpBudgetScope } from './dp-budget.ts';
import { SkyReyDpBudgetLedger } from './dp-budget.ts';
import { SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1, type SkyReyPrivacyDpParameterSet } from './params.ts';

export type RationalEpsilon = Readonly<{
  readonly num: bigint;
  readonly den: bigint;
}>;

export type DpAggregateReleaseRecordV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.dp_aggregate_release.v1';
  readonly scope: DpBudgetScope;
  readonly releaseId: string;
  readonly cellKey: string;
  readonly trueCount: string;
  readonly noisyCount: string;
  readonly suppressed: boolean;
  readonly epsilonNum: string;
  readonly epsilonDen: string;
  readonly epsilonDeltaQ32: string;
  readonly seedCommitment: string;
  readonly releasedAtUtc: UtcInstant;
  readonly recordDigest: string;
}>;

export type DpReleaseRefusal =
  | { readonly ok: false; readonly code: 'CELL_SUPPRESSED' | 'BUDGET_REFUSED'; readonly message: string }
  | { readonly ok: true; readonly release: DpAggregateReleaseRecordV1 };

const TAYLOR_TERMS = 16;

/** Q32 approximation of exp(−num/den) via Taylor series (floor at each term). */
export function expNegQ32(num: bigint, den: bigint): bigint {
  if (num < 0n || den <= 0n) {
    throw new RangeError('expNegQ32 expects non-negative num and positive den');
  }
  if (num === 0n) {
    return ONE;
  }
  const xQ = q(num, den);
  let sum = ONE;
  let term = ONE;
  for (let i = 1n; i <= BigInt(TAYLOR_TERMS); i += 1n) {
    term = floorDiv(-qmul(term, xQ), i);
    sum += term;
    if (term === 0n) {
      break;
    }
  }
  return sum < 0n ? 0n : sum;
}

function oneMinusExpNegQ32(epsilon: RationalEpsilon): bigint {
  const value = ONE - expNegQ32(epsilon.num, epsilon.den);
  return value <= 0n ? 1n : value > ONE ? ONE - 1n : value;
}

/** Sample geometric on {0,1,…} with success probability p (Q32): P(K=k)=(1-p)^k p. */
export function sampleGeometricQ32(rng: DetRng, pQ32: bigint): bigint {
  if (pQ32 <= 0n || pQ32 > ONE) {
    throw new RangeError('pQ32 must be in (0, ONE]');
  }
  const u = rng.below(ONE);
  let oneMinusPto = ONE;
  for (let k = 0n; ; k += 1n) {
    oneMinusPto = qmul(oneMinusPto, ONE - pQ32);
    const cdf = ONE - oneMinusPto;
    if (u < cdf || k >= 4096n) {
      return k;
    }
  }
}

/** Discrete Laplace noise (mean 0): G1 − G2, ε rational. */
export function sampleDiscreteLaplace(rng: DetRng, epsilon: RationalEpsilon): bigint {
  if (epsilon.num <= 0n || epsilon.den <= 0n) {
    throw new RangeError('epsilon num and den must be positive');
  }
  const pQ32 = oneMinusExpNegQ32(epsilon);
  const g1 = sampleGeometricQ32(rng, pQ32);
  const g2 = sampleGeometricQ32(rng, pQ32);
  return g1 - g2;
}

export function dpEpochSeedCommitment(seed: Uint8Array): string {
  if (seed.length !== 32) {
    throw new TypeError('DP epoch seed must be 32 bytes');
  }
  return civicDomainDigest('sunrey/civic/dp_epoch_seed/v1', seed);
}

/** Derive a per-epoch DP seed via KeyProvider (never from the public beacon). */
export function deriveDpEpochSeed(keys: KeyProvider, epochId: string): Buffer {
  const payload = `sunrey/civic/dp_epoch_seed_material/v1\0${epochId}`;
  const signed = keys.sign('DATA_ENCRYPTION', Buffer.from(payload, 'utf8'));
  if (!signed.ok) {
    throw new Error(signed.error.message);
  }
  return createHash('sha256').update(signed.value.hex, 'hex').digest();
}

export function dpNoiseRng(seed: Uint8Array, drawTag: string): DetRng {
  return new DetRng(`sunrey/civic/dp_noise/${drawTag}`, seed);
}

export function epsilonToDeltaQ32(epsilon: RationalEpsilon): bigint {
  return q(epsilon.num, epsilon.den);
}

export function releaseNoisyCount(input: {
  readonly ledger: SkyReyDpBudgetLedger;
  readonly params?: SkyReyPrivacyDpParameterSet;
  readonly scope: DpBudgetScope;
  readonly releaseId: string;
  readonly cellKey: string;
  readonly trueCount: bigint;
  readonly epsilon: RationalEpsilon;
  readonly seed: Uint8Array;
  readonly seedCommitment: string;
  readonly releasedAtUtc: UtcInstant;
}): DpReleaseRefusal {
  const params = input.params ?? SKYREY_PRIVACY_DP_PARAMS_TESTNET_V1;
  if (input.trueCount < 0n) {
    throw new RangeError('trueCount must be non-negative');
  }
  const releasedAtUtc = requireCanonicalCegUtcInstant(input.releasedAtUtc);
  if (input.trueCount < BigInt(params.suppressionThresholdK)) {
    return {
      ok: false,
      code: 'CELL_SUPPRESSED',
      message: `count ${input.trueCount} below k=${params.suppressionThresholdK}`,
    };
  }
  const epsilonDeltaQ32 = epsilonToDeltaQ32(input.epsilon);
  const budget = input.ledger.consume({
    scope: input.scope,
    releaseId: input.releaseId,
    epsilonDeltaQ32,
    queryClass: 'noisy_count',
    consumedAtUtc: releasedAtUtc,
  });
  if (!budget.ok) {
    return { ok: false, code: 'BUDGET_REFUSED', message: budget.error.message };
  }
  const rng = dpNoiseRng(input.seed, `${input.scope.epochId}:${input.cellKey}`);
  const noise = sampleDiscreteLaplace(rng, input.epsilon);
  const noisyCount = input.trueCount + noise;
  const partial = {
    schemaVersion: 'cip.privacy.dp_aggregate_release.v1' as const,
    scope: Object.freeze({ ...input.scope }),
    releaseId: input.releaseId,
    cellKey: input.cellKey,
    trueCount: input.trueCount.toString(),
    noisyCount: noisyCount.toString(),
    suppressed: false,
    epsilonNum: input.epsilon.num.toString(),
    epsilonDen: input.epsilon.den.toString(),
    epsilonDeltaQ32: epsilonDeltaQ32.toString(),
    seedCommitment: input.seedCommitment,
    releasedAtUtc,
  };
  const release = Object.freeze({
    ...partial,
    recordDigest: civicRecordDigest('sunrey/civic/dp_aggregate_release/v1', partial),
  });
  return { ok: true, release };
}