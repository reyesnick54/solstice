/**
 * SFF3-005 — ATLAS (Adaptive Trusted Ledger & Atomic Settlement)
 * Institutional Integration Gateway types.
 *
 * Extends Chunk 91 provider runtime. Simulation only. Institutions remain
 * authoritative for their own balances and payment authority.
 */

import type { LegalEntityId } from '../../../domain/src/legal-entity.ts';
import type { Jurisdiction } from '../../../domain/src/jurisdiction.ts';
import type { SecretReference } from '../../../security/src/secrets.ts';

export const ATLAS_SCHEMA_VERSION = 1 as const;
export const ATLAS_CAPABILITY_ID = 'sunrey-atlas-institutional-gateway' as const;
export const ATLAS_LIVE_CONNECTIVITY_ENABLED = false as const;
export const ATLAS_PRODUCTION_ACTIVE = false as const;
export const ATLAS_PRODUCTION_AUTHORIZED = false as const;

export const INSTITUTION_CLASSIFICATIONS = [
  'BANK',
  'PAYMENT_INSTITUTION',
  'EMI',
  'CUSTODIAN',
  'BROKER_DEALER',
  'CENTRAL_SECURITIES_DEPOSITORY',
  'OTHER_REGULATED',
] as const;
export type InstitutionClassification = (typeof INSTITUTION_CLASSIFICATIONS)[number];

export const INSTITUTION_OPERATIONAL_STATUSES = [
  'DRAFT',
  'ONBOARDING',
  'QUALIFICATION',
  'SIMULATION_ACTIVE',
  'SUSPENDED',
  'REVOKED',
] as const;
export type InstitutionOperationalStatus = (typeof INSTITUTION_OPERATIONAL_STATUSES)[number];

export const INSTITUTION_SECURITY_QUALIFICATION_STATUSES = [
  'NOT_STARTED',
  'IN_REVIEW',
  'QUALIFIED_SIMULATION',
  'FAILED',
  'EXPIRED',
] as const;
export type InstitutionSecurityQualificationStatus =
  (typeof INSTITUTION_SECURITY_QUALIFICATION_STATUSES)[number];

export const INSTITUTION_FINANCIAL_CAPABILITIES = [
  'ACCOUNT_INFORMATION',
  'BALANCE_INFORMATION',
  'TRANSACTION_HISTORY',
  'PAYMENT_INITIATION',
  'FUNDS_RESERVATION',
  'FX_QUOTATION',
  'SETTLEMENT_CONFIRMATION',
  'RECONCILIATION',
  'PROGRAMMABLE_DEPOSIT',
] as const;
export type InstitutionFinancialCapability = (typeof INSTITUTION_FINANCIAL_CAPABILITIES)[number];

export const ATLAS_ADAPTER_AVAILABILITY = [
  'AVAILABLE',
  'UNSUPPORTED',
  'UNAVAILABLE',
  'UNKNOWN',
] as const;
export type AtlasAdapterAvailability = (typeof ATLAS_ADAPTER_AVAILABILITY)[number];

export const ATLAS_GATEWAY_ERROR_CODES = [
  'INSTITUTION_NOT_FOUND',
  'TENANT_ISOLATION_VIOLATION',
  'CAPABILITY_NOT_PERMITTED',
  'OPERATION_UNSUPPORTED',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_TIMEOUT',
  'PROVIDER_CIRCUIT_OPEN',
  'RATE_LIMITED',
  'IDEMPOTENCY_CONFLICT',
  'INVALID_CREDENTIAL_REFERENCE',
  'LIVE_ACTIVATION_FORBIDDEN',
  'VALIDATION_FAILED',
] as const;
export type AtlasGatewayErrorCode = (typeof ATLAS_GATEWAY_ERROR_CODES)[number];

export type AtlasError = {
  readonly code: AtlasGatewayErrorCode | string;
  readonly message: string;
  readonly correlationId?: string;
};

export type AtlasResult<T> =
  | { readonly ok: true; readonly value: T; readonly correlationId: string }
  | { readonly ok: false; readonly error: AtlasError; readonly correlationId: string };

export function atlasOk<T>(value: T, correlationId: string): AtlasResult<T> {
  return Object.freeze({ ok: true, value, correlationId });
}

export function atlasErr(
  code: AtlasGatewayErrorCode | string,
  message: string,
  correlationId: string,
): AtlasResult<never> {
  return Object.freeze({
    ok: false,
    error: Object.freeze({ code, message, correlationId }),
    correlationId,
  });
}

export type InstitutionEndpointRef = {
  readonly endpointId: string;
  readonly baseUrl: string;
  readonly environment: 'SIMULATION' | 'SANDBOX' | 'CERTIFICATION';
  readonly tlsPolicy: 'MTLS_REQUIRED' | 'TLS_1_3';
};

export type InstitutionSettlementConfiguration = {
  readonly settlementMode: 'INSTITUTION_LED' | 'BILATERAL_CONFIRMATION';
  readonly defaultSettlementLagBusinessDays: number;
  readonly supportedSettlementCurrencies: readonly string[];
};

export type InstitutionActivationPolicy = {
  readonly liveCapabilitiesPermitted: false;
  readonly requiresSecurityQualification: true;
  readonly requiresManualReview: true;
  readonly maxSimulationConcurrentConnections: number;
};

export type InstitutionRegistryRecord = {
  readonly institutionId: string;
  readonly legalEntityId: LegalEntityId;
  readonly displayName: string;
  readonly classification: InstitutionClassification;
  readonly jurisdiction: Jurisdiction;
  readonly regulatoryStatusRefs: readonly string[];
  readonly supportedCurrencies: readonly string[];
  readonly permittedCapabilities: readonly InstitutionFinancialCapability[];
  readonly approvedEndpoints: readonly InstitutionEndpointRef[];
  readonly credentialReferences: readonly SecretReference[];
  readonly operationalStatus: InstitutionOperationalStatus;
  readonly securityQualificationStatus: InstitutionSecurityQualificationStatus;
  readonly settlementConfiguration: InstitutionSettlementConfiguration;
  readonly activationPolicy: InstitutionActivationPolicy;
  readonly capabilityManifestId: string;
  readonly adapterBindingId: string;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
  readonly revision: number;
};

export type InstitutionCapabilityManifest = {
  readonly manifestId: string;
  readonly institutionId: string;
  readonly schemaVersion: typeof ATLAS_SCHEMA_VERSION;
  readonly capabilities: Readonly<
    Record<InstitutionFinancialCapability, { readonly enabled: boolean; readonly availability: AtlasAdapterAvailability }>
  >;
  readonly issuedAtUtc: string;
};

export type InstitutionTenantContext = {
  readonly institutionId: string;
  readonly correlationId: string;
  readonly idempotencyKey?: string;
};

export type InstitutionAccountRef = {
  readonly institutionId: string;
  readonly accountId: string;
  readonly currency: string;
};

export type InstitutionAccountState = {
  readonly ref: InstitutionAccountRef;
  readonly accountName: string;
  readonly status: 'OPEN' | 'RESTRICTED' | 'CLOSED';
  readonly restrictions: readonly string[];
};

export type InstitutionBalanceSnapshot = {
  readonly ref: InstitutionAccountRef;
  readonly ledgerBalanceMinorUnits: bigint;
  readonly availableBalanceMinorUnits: bigint;
  readonly holdsMinorUnits: bigint;
  readonly asOfUtc: string;
};

export type InstitutionTransactionEvent = {
  readonly eventId: string;
  readonly ref: InstitutionAccountRef;
  readonly direction: 'CREDIT' | 'DEBIT';
  readonly amountMinorUnits: bigint;
  readonly bookingStatus: 'PENDING' | 'BOOKED' | 'REJECTED';
  readonly narrative: string;
  readonly providerTimestampUtc: string;
  readonly duplicateOfEventId?: string;
};

export type InstitutionStatementRecord = {
  readonly statementId: string;
  readonly ref: InstitutionAccountRef;
  readonly periodStartUtc: string;
  readonly periodEndUtc: string;
  readonly openingBalanceMinorUnits: bigint;
  readonly closingBalanceMinorUnits: bigint;
};

export type InstitutionPaymentQuotationRequest = {
  readonly ref: InstitutionAccountRef;
  readonly amountMinorUnits: bigint;
  readonly currency: string;
  readonly beneficiaryReference: string;
};

export type InstitutionPaymentQuotation = {
  readonly quotationId: string;
  readonly expiresAtUtc: string;
  readonly feeMinorUnits: bigint;
  readonly fxRateNumerator?: bigint;
  readonly fxRateDenominator?: bigint;
};

export type InstitutionFundsReservationRequest = {
  readonly ref: InstitutionAccountRef;
  readonly amountMinorUnits: bigint;
  readonly purpose: string;
  readonly expiresAtUtc: string;
};

export type InstitutionFundsReservation = {
  readonly reservationId: string;
  readonly status: 'HELD' | 'RELEASED' | 'EXPIRED' | 'REJECTED';
};

export type InstitutionAuthorizedPaymentSubmission = {
  readonly ref: InstitutionAccountRef;
  readonly amountMinorUnits: bigint;
  readonly currency: string;
  readonly externalAuthorizationRef: string;
  readonly beneficiaryReference: string;
};

export type InstitutionPaymentStatus = {
  readonly paymentId: string;
  readonly status: 'ACCEPTED' | 'PENDING' | 'SETTLED' | 'REJECTED' | 'UNKNOWN';
  readonly providerStatus: string;
};

export type InstitutionSettlementEvidence = {
  readonly settlementRef: string;
  readonly paymentId: string;
  readonly settledAtUtc: string | null;
  readonly evidenceDigest: string;
};

export type InstitutionReconciliationRequest = {
  readonly institutionId: string;
  readonly fromUtc: string;
  readonly toUtc: string;
  readonly currency: string;
};

export type InstitutionReconciliationReport = {
  readonly institutionId: string;
  readonly matchedCount: number;
  readonly unmatchedCount: number;
  readonly duplicateEventCount: number;
};

export type InstitutionHealthAndCapabilityInfo = {
  readonly institutionId: string;
  readonly operationalStatus: InstitutionOperationalStatus;
  readonly securityQualificationStatus: InstitutionSecurityQualificationStatus;
  readonly adapterHealth: 'HEALTHY' | 'DEGRADED' | 'OUTAGE' | 'UNKNOWN';
  readonly manifest: InstitutionCapabilityManifest;
  readonly liveConnectivityEnabled: typeof ATLAS_LIVE_CONNECTIVITY_ENABLED;
};

/**
 * Canonical InstitutionalBankingAdapter port.
 */
export type InstitutionalBankingAdapter = {
  readonly adapterId: string;
  readonly institutionId: string;

  getAccountState(
    ctx: InstitutionTenantContext,
    ref: InstitutionAccountRef,
  ): Promise<AtlasResult<InstitutionAccountState>>;

  getAvailableBalance(
    ctx: InstitutionTenantContext,
    ref: InstitutionAccountRef,
  ): Promise<AtlasResult<InstitutionBalanceSnapshot>>;

  retrieveTransactionEvents(
    ctx: InstitutionTenantContext,
    ref: InstitutionAccountRef,
    fromUtc: string,
    toUtc: string,
  ): Promise<AtlasResult<readonly InstitutionTransactionEvent[]>>;

  retrieveStatementRecords(
    ctx: InstitutionTenantContext,
    ref: InstitutionAccountRef,
    fromUtc: string,
    toUtc: string,
  ): Promise<AtlasResult<readonly InstitutionStatementRecord[]>>;

  requestPaymentQuotation(
    ctx: InstitutionTenantContext,
    request: InstitutionPaymentQuotationRequest,
  ): Promise<AtlasResult<InstitutionPaymentQuotation>>;

  requestFundsReservation(
    ctx: InstitutionTenantContext,
    request: InstitutionFundsReservationRequest,
  ): Promise<AtlasResult<InstitutionFundsReservation>>;

  submitIndependentlyAuthorizedPayment(
    ctx: InstitutionTenantContext,
    submission: InstitutionAuthorizedPaymentSubmission,
  ): Promise<AtlasResult<InstitutionPaymentStatus>>;

  retrieveTransactionStatus(
    ctx: InstitutionTenantContext,
    paymentId: string,
  ): Promise<AtlasResult<InstitutionPaymentStatus>>;

  retrieveSettlementEvidence(
    ctx: InstitutionTenantContext,
    paymentId: string,
  ): Promise<AtlasResult<InstitutionSettlementEvidence>>;

  reconcileTransactions(
    ctx: InstitutionTenantContext,
    request: InstitutionReconciliationRequest,
  ): Promise<AtlasResult<InstitutionReconciliationReport>>;

  retrieveInstitutionHealthAndCapabilityInfo(
    ctx: InstitutionTenantContext,
  ): Promise<AtlasResult<InstitutionHealthAndCapabilityInfo>>;
};