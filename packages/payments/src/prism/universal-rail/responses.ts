import { normalizeProviderOrIsoStatus } from '../../atlas/status-engine.ts';
import type { FinancialRailResponseClassification } from './types.ts';

/**
 * Maps provider / ISO observations to PRISM canonical response classes and
 * ATLAS finality hints (acceptance ≠ settlement).
 */
export function classifyProviderResponse(providerStatus: string): {
  readonly classification: FinancialRailResponseClassification;
  readonly atlasSettlementFinality: boolean;
  readonly atlasAcceptanceOnly: boolean;
} {
  const atlas = normalizeProviderOrIsoStatus(providerStatus);
  let classification: FinancialRailResponseClassification;
  switch (atlas.normalized) {
    case 'ACCEPTED':
      classification = atlas.isAcceptanceOnly ? 'SUBMITTED' : 'ACCEPTED';
      break;
    case 'REJECTED':
      classification = 'REJECTED';
      break;
    case 'PENDING':
    case 'PROCESSING':
      classification = 'PENDING';
      break;
    case 'SETTLED':
      classification = 'FINALIZED';
      break;
    case 'RETURNED':
      classification = 'RETURNED';
      break;
    case 'CANCELLED':
      classification = 'REFUNDED';
      break;
    case 'UNKNOWN':
    case 'SUBMISSION_UNKNOWN':
    case 'REQUIRES_RECONCILIATION':
      classification = 'UNKNOWN';
      break;
    default:
      classification = 'UNKNOWN';
  }
  return Object.freeze({
    classification,
    atlasSettlementFinality: atlas.isSettlementFinality,
    atlasAcceptanceOnly: atlas.isAcceptanceOnly,
  });
}

export function mapSimulatedStatus(
  status: FinancialRailResponseClassification,
): FinancialRailResponseClassification {
  return status;
}