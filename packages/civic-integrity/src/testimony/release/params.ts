/**
 * Testimony aggregate DP release parameters (P10.7, legalReviewState RESEARCH_REQUIRED).
 */

import type { RationalEpsilon } from '../../privacy/dp.ts';

/** Max cells a single witness token may contribute to per release (contribution bounding). */
export const TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS = 3 as const;

/** Per-release ε budget (rational); split evenly across cells a witness may touch. */
export const TESTIMONY_RELEASE_EPSILON: RationalEpsilon = Object.freeze({ num: 1n, den: 1n });

export const TESTIMONY_RELEASE_EPSILON_CELL: RationalEpsilon = Object.freeze({
  num: TESTIMONY_RELEASE_EPSILON.num,
  den: TESTIMONY_RELEASE_EPSILON.den * BigInt(TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS),
});

/** Published base count floor before noisy threshold (k). */
export const TESTIMONY_RELEASE_K_THRESHOLD = 20n;

/** δ for noisy suppression tail (rational 1 / 10^6). */
export const TESTIMONY_RELEASE_DELTA = Object.freeze({ num: 1n, den: 1_000_000n });

/**
 * Smallest T with P[noise ≥ T] ≤ δ for discrete Laplace (ε_cell = 1/3).
 * P[X ≥ T] = e^(−ε·T) / (1 + e^(−ε)) — exact rational derivation in threshold.ts.
 */
export const TESTIMONY_RELEASE_PINNED_NOISE_THRESHOLD_T: bigint = 40n;

export const TESTIMONY_DP_DATASET_ID = 'cip.testimony' as const;

/** Annual ε per dataset (rational 4/1) in Q32.32 for ledger caps. */
export const TESTIMONY_RELEASE_EPSILON_YEAR_Q32 = 4n * (1n << 32n);

export const TESTIMONY_RELEASE_QUERY_VERSION = '1' as const;