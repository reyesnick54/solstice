import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';

export const EXTERNAL_STABLECOIN_SETTLEMENT_SCHEMA =
  'sunrey.sff3.prism.external-stablecoin-settlement.v1' as const;

export const EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-prism-external-stablecoin-settlement' as const,
  schemaVersion: EXTERNAL_STABLECOIN_SETTLEMENT_SCHEMA,
  environment: 'simulation' as const,
  mayActivateLiveProviders: false as const,
  mayPostLedger: false as const,
  mayMintNative: false as const,
  mayListOnExchange: false as const,
});

export const EXTERNAL_FUNDING_LIFECYCLE_STAGES = Object.freeze([
  'CREATED',
  'AWAITING_FUNDING',
  'EXTERNAL_FUNDS_DETECTED',
  'COMPLIANCE_PENDING',
  'EXTERNAL_FINALITY_PENDING',
  'EXTERNAL_FINALITY_VERIFIED',
  'FIAT_CONVERSION_PENDING',
  'FIAT_SETTLEMENT_CONFIRMED',
  'LEDGER_POSTING_AUTHORIZED',
  'CREDITED',
  'RECONCILED',
  'REJECTED',
  'EXCEPTION',
  'REFUND_PENDING',
  'REFUNDED',
] as const);

export type ExternalFundingLifecycleStage = (typeof EXTERNAL_FUNDING_LIFECYCLE_STAGES)[number];

export type IssuerRiskClassification = 'INSTITUTIONAL_LOW' | 'REGULATED_MEDIUM' | 'ELEVATED' | 'PROHIBITED';

export type SettlementInstrumentActivationState = 'DISABLED' | 'SIMULATION_ONLY' | 'RESTRICTED' | 'REVOKED';

export type ReconciliationStatus = 'PENDING' | 'MATCHED' | 'EXCEPTION' | 'WRITTEN_OFF';

export type ExternalFundingRecord = {
  readonly fundingId: string;
  readonly principalRef: string;
  readonly providerId: string;
  readonly instrumentKey: string;
  readonly externalTransactionRef: string | null;
  readonly externalAmountMinor: bigint;
  readonly externalTokenDenomination: string;
  readonly confirmedFiatMinor: bigint | null;
  readonly fiatCurrency: CurrencyCode;
  readonly feesMinor: bigint;
  readonly sourceVerificationRef: string | null;
  readonly complianceEvidenceRef: string | null;
  readonly externalFinalityEvidenceRef: string | null;
  readonly fiatSettlementEvidenceRef: string | null;
  readonly reconciliationStatus: ReconciliationStatus;
  readonly lifecycleStage: ExternalFundingLifecycleStage;
  readonly providerAuthenticated: boolean;
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
};

export type ProviderIntegrationProfileKind = 'SIMULATION_STUB' | 'EVALUATION_PROFILE';

export type StablecoinSettlementProviderProfile = {
  readonly profileId: string;
  readonly displayName: string;
  readonly kind: ProviderIntegrationProfileKind;
  readonly railId: string | null;
  readonly supportedProviderIds: readonly string[];
  readonly jurisdictions: readonly string[];
  readonly certificationClaimed: false;
  readonly liveConnectivity: false;
  readonly notes: string;
};