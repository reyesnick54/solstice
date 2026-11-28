import type { DiscrepancySeverity } from './taxonomy.ts';
import type { ReconciliationClassification } from './taxonomy.ts';

/**
 * Deterministic severity from classification and materiality.
 */
export function classifyDiscrepancySeverity(input: {
  readonly classification: ReconciliationClassification;
  readonly exposureMinor: bigint;
  readonly materialityThresholdMinor: bigint;
  readonly currency: string;
}): DiscrepancySeverity {
  if (input.classification === 'MATCHED') {
    return 'INFORMATIONAL';
  }
  if (input.classification === 'PENDING_EXPECTED_SETTLEMENT') {
    return 'LOW';
  }
  if (input.exposureMinor >= input.materialityThresholdMinor) {
    return 'MATERIAL';
  }
  switch (input.classification) {
    case 'AMOUNT_MISMATCH':
    case 'CURRENCY_MISMATCH':
    case 'FINALITY_MISMATCH':
      return 'HIGH';
    case 'MISSING_INTERNAL_RECORD':
    case 'MISSING_EXTERNAL_RECORD':
      return 'HIGH';
    case 'DUPLICATE_RECORD':
      return 'MEDIUM';
    case 'UNEXPECTED_TRANSACTION':
    case 'DISPUTED':
      return 'HIGH';
    case 'MANUAL_REVIEW_REQUIRED':
      return 'MEDIUM';
    default:
      return 'MEDIUM';
  }
}