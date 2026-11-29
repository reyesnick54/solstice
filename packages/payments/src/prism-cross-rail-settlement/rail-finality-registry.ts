import { createSimulationFinancialRailRegistry, findRail } from '../prism-universal-rail/registry.ts';
import { RAIL_FINALITY_PROFILE_SCHEMA } from './constants.ts';
import type { RailFinalityProfile } from './types.ts';

const PROFILE_VERSION = '2026-11-29.1' as const;

function profileForRail(railId: string): RailFinalityProfile | null {
  const rail = findRail(createSimulationFinancialRailRegistry(), railId);
  if (!rail) {
    return null;
  }
  const classification = rail.classification;
  const base: Omit<RailFinalityProfile, 'chargebackExposure' | 'reversalEligible' | 'cancellationWindowSeconds'> = {
    schemaVersion: RAIL_FINALITY_PROFILE_SCHEMA,
    profileVersion: PROFILE_VERSION,
    railId: rail.railId,
    providerId: rail.providerId,
    settlementInstrument: rail.settlementInstruments[0] ?? 'FIAT',
    acknowledgementSemantics: 'PROVIDER_CONFIRMATION',
    fundingAvailabilitySemantics: 'OPERATIONAL_AVAILABILITY',
    requiredExternalConfirmations: ['provider_status_query'],
    legalFinalityReference: null,
    contractualFinalityReference: `sim:${classification}:contractual.v1`,
    cancellationWindowSeconds: null,
    returnOrDisputeConditions: [],
    reconciliationRequired: true,
    maxPermittedUnresolvedExposureMinor: 5_000_000_00n,
  };

  switch (classification) {
    case 'CARD_FUNDING_PROVIDER':
      return Object.freeze({
        ...base,
        acknowledgementSemantics: 'TECHNICAL_ACCEPTANCE',
        fundingAvailabilitySemantics: 'PROVISIONAL_CREDIT',
        requiredExternalConfirmations: ['provider_status_query', 'chargeback_monitor'],
        cancellationWindowSeconds: rail.finality.provisionalWindowSeconds,
        reversalEligible: true,
        chargebackExposure: true,
        returnOrDisputeConditions: Object.freeze(['CHARGEBACK', 'FRAUD_DISPUTE']),
        maxPermittedUnresolvedExposureMinor: 500_000_00n,
      });
    case 'EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER':
      return Object.freeze({
        ...base,
        acknowledgementSemantics: 'PROVIDER_SUBMISSION_ACK',
        fundingAvailabilitySemantics: 'PROVISIONAL_CREDIT',
        requiredExternalConfirmations: [
          'provider_status_query',
          'fiat_conversion_confirmation',
          'blockchain_confirmations',
        ],
        cancellationWindowSeconds: null,
        reversalEligible: false,
        chargebackExposure: false,
        returnOrDisputeConditions: Object.freeze(['FIAT_CONVERSION_PENDING']),
        maxPermittedUnresolvedExposureMinor: 2_000_000_00n,
      });
    case 'INTERNATIONAL_BANK_TRANSFER':
    case 'REGULATED_REMITTANCE_PROVIDER':
      return Object.freeze({
        ...base,
        fundingAvailabilitySemantics: 'SETTLED_AVAILABLE',
        cancellationWindowSeconds: 172_800,
        reversalEligible: true,
        chargebackExposure: false,
        returnOrDisputeConditions: Object.freeze(['CORRESPONDENT_RETURN']),
      });
    case 'REAL_TIME_PAYMENT_NETWORK':
      return Object.freeze({
        ...base,
        fundingAvailabilitySemantics: 'SETTLED_AVAILABLE',
        acknowledgementSemantics: 'INSTITUTIONAL_ACK',
        requiredExternalConfirmations: ['provider_status_query', 'institution_ack'],
        cancellationWindowSeconds: null,
        reversalEligible: false,
        chargebackExposure: false,
        returnOrDisputeConditions: Object.freeze([]),
      });
    case 'FX_SETTLEMENT_PROVIDER':
      return Object.freeze({
        ...base,
        fundingAvailabilitySemantics: 'OPERATIONAL_AVAILABILITY',
        requiredExternalConfirmations: ['provider_status_query', 'fx_booking_confirmation'],
        cancellationWindowSeconds: null,
        reversalEligible: false,
        chargebackExposure: false,
        returnOrDisputeConditions: Object.freeze([]),
      });
    default:
      return Object.freeze({
        ...base,
        reversalEligible: rail.finality.fundingReversible,
        chargebackExposure: false,
        cancellationWindowSeconds: rail.finality.provisionalWindowSeconds,
      });
  }
}

export type RailFinalityRegistry = {
  readonly schemaVersion: typeof RAIL_FINALITY_PROFILE_SCHEMA;
  readonly profileVersion: typeof PROFILE_VERSION;
  readonly profiles: readonly RailFinalityProfile[];
};

export function createRailFinalityRegistry(): RailFinalityRegistry {
  const rails = createSimulationFinancialRailRegistry().rails;
  const profiles = rails
    .map((r) => profileForRail(r.railId))
    .filter((row): row is RailFinalityProfile => row !== null);
  return Object.freeze({
    schemaVersion: RAIL_FINALITY_PROFILE_SCHEMA,
    profileVersion: PROFILE_VERSION,
    profiles,
  });
}

export function findRailFinalityProfile(railId: string): RailFinalityProfile | null {
  return profileForRail(railId);
}