import type { TestimonyPlaintext } from '../plaintext.ts';

/**
 * Decode a sealed testimony envelope inside the aggregation plane only (P10.6+).
 * Wave 10 foundation: not implemented until envelope + DP aggregation land.
 */
export function openTestimony(_envelope: unknown, _dataKey: Uint8Array): TestimonyPlaintext {
  throw new Error('openTestimony is not available until testimony envelope aggregation is implemented');
}