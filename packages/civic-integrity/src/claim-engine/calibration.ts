import type { CipCalibratedConfidenceQ32 } from './taxonomy.ts';

/** Algorithm A3 — fixed-point abstention band (ADR-0053 default delta = 0.25 → Q32.32). */
export const CIP_CALIBRATION_DELTA_Q32 = 1073741824n; // floor(0.25 * 2^32)
export const CIP_CALIBRATION_SUBMIT_THRESHOLD_Q32 = 2147483648n; // floor(0.50 * 2^32)

export type CalibrationDecision =
  | { readonly decision: 'SUBMIT' }
  | { readonly decision: 'ABSTAIN'; readonly reason: 'BELOW_SUBMIT_THRESHOLD' | 'WITHIN_DELTA_BAND' }
  | { readonly decision: 'HUMAN_REVIEW'; readonly reason: 'BORDERLINE_CONFIDENCE' };

export function calibrateProposalConfidence(confidenceQ32: CipCalibratedConfidenceQ32): CalibrationDecision {
  if (confidenceQ32 < 0n) {
    throw new RangeError('confidenceQ32 must be non-negative');
  }
  if (confidenceQ32 < CIP_CALIBRATION_SUBMIT_THRESHOLD_Q32) {
    const lower = CIP_CALIBRATION_SUBMIT_THRESHOLD_Q32 - CIP_CALIBRATION_DELTA_Q32;
    if (confidenceQ32 >= lower) {
      return Object.freeze({ decision: 'HUMAN_REVIEW', reason: 'BORDERLINE_CONFIDENCE' });
    }
    return Object.freeze({ decision: 'ABSTAIN', reason: 'BELOW_SUBMIT_THRESHOLD' });
  }
  const upper = CIP_CALIBRATION_SUBMIT_THRESHOLD_Q32 + CIP_CALIBRATION_DELTA_Q32;
  if (confidenceQ32 < upper) {
    return Object.freeze({ decision: 'HUMAN_REVIEW', reason: 'BORDERLINE_CONFIDENCE' });
  }
  return Object.freeze({ decision: 'SUBMIT' });
}