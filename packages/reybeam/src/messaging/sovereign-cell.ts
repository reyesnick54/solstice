/** Sovereign Cell identifiers aligned with SunRey hard residency filter (simulation vocabulary). */
export const REYBEAM_SOVEREIGN_CELL_IDS = Object.freeze([
  'US',
  'EU',
  'UK',
  'SA',
  'AE',
] as const);

export type ReyBeamSovereignCellId = (typeof REYBEAM_SOVEREIGN_CELL_IDS)[number];

export function isReyBeamSovereignCellId(value: string): value is ReyBeamSovereignCellId {
  return (REYBEAM_SOVEREIGN_CELL_IDS as readonly string[]).includes(value);
}