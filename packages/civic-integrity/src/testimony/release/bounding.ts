/**
 * Witness contribution bounding before counts leave the release runtime (P10.7).
 */

import type { TestimonyPlaintext } from '../plaintext.ts';
import { parseTestimonyCellPayload } from '../plaintext/cell-payload.ts';
import { TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS } from './params.ts';

export type TestimonyReleaseCellKey = Readonly<{
  readonly categoryCode: string;
  readonly regionIso3166_2: string;
  readonly monthBucket: string;
}>;

export function testimonyReleaseCellKey(plaintext: TestimonyPlaintext): TestimonyReleaseCellKey {
  const cell = parseTestimonyCellPayload(plaintext);
  return Object.freeze({
    categoryCode: cell.categoryCode,
    regionIso3166_2: cell.regionIso3166_2,
    monthBucket: cell.monthBucket,
  });
}

export function cellKeyId(cell: TestimonyReleaseCellKey): string {
  return `${cell.monthBucket}\0${cell.regionIso3166_2}\0${cell.categoryCode}`;
}

export type BoundedCellCounts = Readonly<{
  readonly cells: readonly TestimonyReleaseCellKey[];
  readonly counts: readonly bigint[];
}>;

/**
 * Count each witness at most once per cell and in at most C cells per release.
 * Later appearances of a witness in extra cells are dropped.
 */
export function applyContributionBounding(
  plaintexts: readonly TestimonyPlaintext[],
  maxCellsPerWitness: number = TESTIMONY_RELEASE_MAX_CELLS_PER_WITNESS,
): BoundedCellCounts {
  const counts = new Map<string, bigint>();
  const keys = new Map<string, TestimonyReleaseCellKey>();
  const witnessCells = new Map<string, Set<string>>();

  for (const row of plaintexts) {
    const cell = testimonyReleaseCellKey(row);
    const witnessToken = parseTestimonyCellPayload(row).witnessToken;
    const id = cellKeyId(cell);
    let seenCells = witnessCells.get(witnessToken);
    if (!seenCells) {
      seenCells = new Set();
      witnessCells.set(witnessToken, seenCells);
    }
    if (seenCells.has(id)) {
      continue;
    }
    if (seenCells.size >= maxCellsPerWitness) {
      continue;
    }
    seenCells.add(id);
    keys.set(id, cell);
    counts.set(id, (counts.get(id) ?? 0n) + 1n);
  }

  const ordered = [...keys.keys()].sort((a, b) => a.localeCompare(b));
  return Object.freeze({
    cells: Object.freeze(ordered.map((id) => keys.get(id)!)),
    counts: Object.freeze(ordered.map((id) => counts.get(id) ?? 0n)),
  });
}