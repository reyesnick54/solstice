/**
 * Civic measures and methodology board (P8.1). Publication remains off until counsel review.
 */

/** Not a LIVE_* flag — publication API stays disabled in testnet scaffolding. */
export const PUBLICATION_ENABLED = false as const;

export * from './anchor.ts';
export * from './board.ts';
export * from './domain.ts';