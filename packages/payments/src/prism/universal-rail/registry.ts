import { asLegalEntityId } from '../../../../domain/src/legal-entity.ts';
import type { CurrencyCode } from '../../../../domain/src/currency.ts';
import { finalityProfileForClassification } from './finality-profiles.ts';
import {
  FINANCIAL_RAIL_REGISTRY_VERSION,
  type FinancialRailClassification,
  type FinancialRailRecord,
} from './types.ts';

const DEFAULT_SCHEDULE = Object.freeze({
  timezone: 'UTC' as const,
  weekdaysUtc: Object.freeze([1, 2, 3, 4, 5]),
  openHourUtc: 0,
  closeHourUtc: 24,
});

function rail(
  input: Omit<FinancialRailRecord, 'registryVersion' | 'operatingSchedule' | 'finality'> & {
    readonly operatingSchedule?: FinancialRailRecord['operatingSchedule'];
  },
): FinancialRailRecord {
  const profile = finalityProfileForClassification(input.classification);
  return Object.freeze({
    registryVersion: FINANCIAL_RAIL_REGISTRY_VERSION,
    operatingSchedule: input.operatingSchedule ?? DEFAULT_SCHEDULE,
    finality: Object.freeze({
      irreversibleAfter: profile.irreversibleAfter,
      provisionalWindowSeconds: profile.provisionalWindowSeconds,
      fundingReversible: profile.fundingReversible,
    }),
    ...input,
  });
}

export type FinancialRailRegistry = {
  readonly version: typeof FINANCIAL_RAIL_REGISTRY_VERSION;
  readonly rails: readonly FinancialRailRecord[];
};

export function createSimulationFinancialRailRegistry(): FinancialRailRegistry {
  const providerEntity = asLegalEntityId('le_sim_prism_provider');
  const rails: FinancialRailRecord[] = [
    rail({
      railId: 'prism-sim-us-domestic-ach',
      providerId: 'PRISM_SIM_US_DOMESTIC',
      providerLegalEntityId: providerEntity,
      classification: 'DOMESTIC_BANK_TRANSFER',
      supportedJurisdictions: ['US'],
      supportedCurrencies: ['USD'] as CurrencyCode[],
      fundingMethods: ['BANK_ACCOUNT'],
      payoutMethods: ['BANK_ACCOUNT'],
      settlementInstruments: ['FIAT'],
      amountBounds: { minMinorUnits: 100n, maxMinorUnits: 10_000_000_00n },
      expectedSettlementSeconds: 86_400,
      cancellationSupported: true,
      refundSupported: false,
      requiredComplianceEvidence: ['KYC_TIER_1'],
      authenticationMechanisms: ['MTLS', 'SIGNED_API'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
    rail({
      railId: 'prism-sim-eu-international',
      providerId: 'PRISM_SIM_EU_INTL',
      providerLegalEntityId: providerEntity,
      classification: 'INTERNATIONAL_BANK_TRANSFER',
      supportedJurisdictions: ['US', 'DE', 'FR', 'ES', 'IT'],
      supportedCurrencies: ['EUR', 'USD'] as CurrencyCode[],
      fundingMethods: ['BANK_ACCOUNT', 'INSTITUTIONAL_ACCOUNT'],
      payoutMethods: ['BANK_ACCOUNT'],
      settlementInstruments: ['FIAT', 'CORRESPONDENT_CREDIT'],
      amountBounds: { minMinorUnits: 1_00n, maxMinorUnits: 50_000_000_00n },
      expectedSettlementSeconds: 172_800,
      cancellationSupported: false,
      refundSupported: true,
      requiredComplianceEvidence: ['KYC_TIER_2', 'PURPOSE_OF_PAYMENT'],
      authenticationMechanisms: ['MTLS', 'OAUTH2'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
    rail({
      railId: 'prism-sim-rtp',
      providerId: 'PRISM_SIM_RTP',
      providerLegalEntityId: providerEntity,
      classification: 'REAL_TIME_PAYMENT_NETWORK',
      supportedJurisdictions: ['US'],
      supportedCurrencies: ['USD'] as CurrencyCode[],
      fundingMethods: ['BANK_ACCOUNT'],
      payoutMethods: ['BANK_ACCOUNT'],
      settlementInstruments: ['FIAT'],
      amountBounds: { minMinorUnits: 1n, maxMinorUnits: 1_000_000_00n },
      expectedSettlementSeconds: 30,
      cancellationSupported: false,
      refundSupported: false,
      requiredComplianceEvidence: ['KYC_TIER_1'],
      authenticationMechanisms: ['SIGNED_API'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
    rail({
      railId: 'prism-sim-card-funding',
      providerId: 'PRISM_SIM_CARD',
      providerLegalEntityId: providerEntity,
      classification: 'CARD_FUNDING_PROVIDER',
      supportedJurisdictions: ['US', 'GB'],
      supportedCurrencies: ['USD', 'GBP'] as CurrencyCode[],
      fundingMethods: ['CARD'],
      payoutMethods: ['BANK_ACCOUNT'],
      settlementInstruments: ['FIAT'],
      amountBounds: { minMinorUnits: 50n, maxMinorUnits: 25_000_00n },
      expectedSettlementSeconds: 3_600,
      cancellationSupported: true,
      refundSupported: true,
      requiredComplianceEvidence: ['KYC_TIER_1', 'SCA_WHEN_REQUIRED'],
      authenticationMechanisms: ['SIGNED_API', 'WEBHOOK_SIGNATURE'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
    rail({
      railId: 'prism-sim-fx',
      providerId: 'PRISM_SIM_FX',
      providerLegalEntityId: providerEntity,
      classification: 'FX_SETTLEMENT_PROVIDER',
      supportedJurisdictions: ['US', 'DE'],
      supportedCurrencies: ['USD', 'EUR'] as CurrencyCode[],
      fundingMethods: ['BANK_ACCOUNT', 'INSTITUTIONAL_ACCOUNT'],
      payoutMethods: ['BANK_ACCOUNT'],
      settlementInstruments: ['FIAT'],
      amountBounds: { minMinorUnits: 1_00n, maxMinorUnits: 5_000_000_00n },
      expectedSettlementSeconds: 7_200,
      cancellationSupported: false,
      refundSupported: false,
      requiredComplianceEvidence: ['FX_DISCLOSURE'],
      authenticationMechanisms: ['OAUTH2', 'SIGNED_API'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
    rail({
      railId: 'prism-sim-stablecoin-fiat-bridge',
      providerId: 'prism-settlement-sim',
      providerLegalEntityId: providerEntity,
      classification: 'EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER',
      supportedJurisdictions: ['US'],
      supportedCurrencies: ['USD'] as CurrencyCode[],
      fundingMethods: ['STABLECOIN_PROVIDER'],
      payoutMethods: ['BANK_ACCOUNT'],
      settlementInstruments: ['FIAT'],
      amountBounds: { minMinorUnits: 1_00n, maxMinorUnits: 2_000_000_00n },
      expectedSettlementSeconds: 600,
      cancellationSupported: false,
      refundSupported: false,
      requiredComplianceEvidence: ['PRISM_PROVIDER_SETTLEMENT'],
      authenticationMechanisms: ['SIGNED_API', 'WEBHOOK_SIGNATURE'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
    rail({
      railId: 'prism-sim-merchant-payout',
      providerId: 'PRISM_SIM_MERCHANT',
      providerLegalEntityId: providerEntity,
      classification: 'MERCHANT_PAYOUT_PROVIDER',
      supportedJurisdictions: ['US', 'AE'],
      supportedCurrencies: ['USD', 'AED'] as CurrencyCode[],
      fundingMethods: ['INSTITUTIONAL_ACCOUNT'],
      payoutMethods: ['MERCHANT_ACCOUNT', 'BANK_ACCOUNT'],
      settlementInstruments: ['FIAT'],
      amountBounds: { minMinorUnits: 1n, maxMinorUnits: 500_000_00n },
      expectedSettlementSeconds: 43_200,
      cancellationSupported: true,
      refundSupported: true,
      requiredComplianceEvidence: ['MERCHANT_KYC'],
      authenticationMechanisms: ['MTLS', 'OAUTH2'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
    rail({
      railId: 'prism-sim-outage-backup',
      providerId: 'PRISM_SIM_FAILOVER',
      providerLegalEntityId: providerEntity,
      classification: 'DOMESTIC_BANK_TRANSFER',
      supportedJurisdictions: ['US'],
      supportedCurrencies: ['USD'] as CurrencyCode[],
      fundingMethods: ['BANK_ACCOUNT'],
      payoutMethods: ['BANK_ACCOUNT'],
      settlementInstruments: ['FIAT'],
      amountBounds: { minMinorUnits: 100n, maxMinorUnits: 10_000_000_00n },
      expectedSettlementSeconds: 86_400,
      cancellationSupported: true,
      refundSupported: false,
      requiredComplianceEvidence: ['KYC_TIER_1'],
      authenticationMechanisms: ['SIGNED_API'],
      securityQualification: 'SANDBOX',
      productionActivation: 'SIMULATION_ONLY',
      enabled: true,
    }),
  ];
  return Object.freeze({
    version: FINANCIAL_RAIL_REGISTRY_VERSION,
    rails: Object.freeze(rails),
  });
}

export function findRail(registry: FinancialRailRegistry, railId: string): FinancialRailRecord | null {
  return registry.rails.find((row) => row.railId === railId) ?? null;
}

export function railsByClassification(
  registry: FinancialRailRegistry,
  classification: FinancialRailClassification,
): readonly FinancialRailRecord[] {
  return Object.freeze(registry.rails.filter((row) => row.classification === classification && row.enabled));
}