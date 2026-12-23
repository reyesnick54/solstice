/** Re-export Q32 helpers for measures (Wave 8). Implementation lives in verification/fixed.ts. */
export { ONE, q, qmul, qdiv, qsqrt, floorDiv, compareCodeUnits } from '../verification/fixed.ts';

export type Q32 = bigint;