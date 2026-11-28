/**
 * Institutional Deposit Claim — distinct from native crypto, stablecoins,
 * treasury assets, customer wallet balances, and exchange listings.
 */

import type { LegalEntityId } from '../../../../domain/src/legal-entity.ts';
import type { Jurisdiction } from '../../../../domain/src/jurisdiction.ts';
import type { UtcInstant } from '../../../../domain/src/time.ts';
import {
  PROGRAMMABLE_DEPOSIT_CLASSIFICATION,
  PROGRAMMABLE_DEPOSIT_SCHEMA_VERSION,
} from './constants.ts';
import type { ProgrammableDepositReasonCode } from './taxonomy.ts';

export const CLAIM_LIFECYCLE_STATUSES = [
  'DRAFT',
  'ISSUANCE_REQUESTED',
  'ISSUANCE_AUTHORIZED',
  'FUNDING_VERIFIED',
  'ISSUED',
  'TRANSFER_PENDING',
  'TRANSFERRED',
  'REDEMPTION_REQUESTED',
  'REDEMPTION_PENDING',
  'REDEEMED',
  'RESTRICTED',
  'DISPUTED',
  'CANCELLED',
] as const;
export type ClaimLifecycleStatus = (typeof CLAIM_LIFECYCLE_STATUSES)[number];

export type TransferRestrictionPolicy = {
  readonly transferable: boolean;
  readonly permittedHolderClasses: readonly string[];
  readonly jurisdictionalCaps: readonly Jurisdiction[];
  readonly partialTransferAllowed: boolean;
  readonly minTransferMinorUnits: bigint | null;
};

export type RedemptionConditions = {
  readonly redeemableAt: 'ON_DEMAND' | 'SCHEDULED' | 'INSTITUTION_CONFIRMATION';
  readonly noticePeriodHours: number;
  readonly settlementLagBusinessDays: number;
  readonly restrictedUntilUtc: UtcInstant | null;
};

export type ConditionalPaymentSchedule = {
  readonly scheduleId: string;
  readonly executeAtUtc: UtcInstant;
  readonly beneficiaryRef: string;
  readonly amountMinorUnits: bigint;
  readonly currency: string;
  readonly deliveryPredicateRef: string | null;
  readonly status: 'SCHEDULED' | 'EXECUTED' | 'CANCELLED' | 'FAILED';
};

export type EscrowReservation = {
  readonly reservationId: string;
  readonly amountMinorUnits: bigint;
  readonly purpose: string;
  readonly expiresAtUtc: UtcInstant;
  readonly status: 'HELD' | 'RELEASED' | 'EXPIRED' | 'SETTLED';
};

export type InstitutionalDepositClaim = {
  readonly claimId: string;
  readonly schemaVersion: typeof PROGRAMMABLE_DEPOSIT_SCHEMA_VERSION;
  readonly classification: typeof PROGRAMMABLE_DEPOSIT_CLASSIFICATION;
  readonly issuingInstitutionId: string;
  readonly issuingLegalEntityId: LegalEntityId;
  readonly currency: string;
  readonly nominalAmountMinorUnits: bigint;
  readonly outstandingAmountMinorUnits: bigint;
  readonly authorizedHolderId: string;
  readonly underlyingLiabilityRef: string;
  readonly issuanceAuthorizationRef: string;
  readonly transferRestrictions: TransferRestrictionPolicy;
  readonly redemptionConditions: RedemptionConditions;
  readonly jurisdiction: Jurisdiction;
  readonly policyVersion: string;
  readonly evidenceReference: string;
  readonly chainCommitmentRef: string | null;
  readonly lifecycleStatus: ClaimLifecycleStatus;
  readonly conditionalPayments: readonly ConditionalPaymentSchedule[];
  readonly escrowReservations: readonly EscrowReservation[];
  readonly createdAtUtc: UtcInstant;
  readonly updatedAtUtc: UtcInstant;
  readonly revision: number;
};

export type QualifiedProgrammableDepositIssuer = {
  readonly institutionId: string;
  readonly legalEntityId: LegalEntityId;
  readonly displayName: string;
  readonly jurisdiction: Jurisdiction;
  readonly supportedCurrencies: readonly string[];
  readonly regulatoryStatusRefs: readonly string[];
  readonly securityQualificationStatus: 'QUALIFIED_SIMULATION';
  readonly operationalStatus: 'SIMULATION_ACTIVE';
  readonly policyVersion: string;
};

export type LiabilityFundingEvidence = {
  readonly liabilityRef: string;
  readonly institutionId: string;
  readonly accountId: string;
  readonly currency: string;
  readonly verifiedBalanceMinorUnits: bigint;
  readonly fundingEvidenceId: string;
  readonly verifiedAtUtc: UtcInstant;
};

export type ProgrammableDepositError = {
  readonly code: ProgrammableDepositReasonCode | string;
  readonly message: string;
};

export type ProgrammableDepositResult<T> =
  | { readonly ok: true; readonly value: T; readonly correlationId: string }
  | { readonly ok: false; readonly error: ProgrammableDepositError; readonly correlationId: string };

export function pdcOk<T>(value: T, correlationId: string): ProgrammableDepositResult<T> {
  return Object.freeze({ ok: true, value, correlationId });
}

export function pdcErr(
  code: ProgrammableDepositReasonCode | string,
  message: string,
  correlationId: string,
): ProgrammableDepositResult<never> {
  return Object.freeze({
    ok: false,
    error: Object.freeze({ code, message }),
    correlationId,
  });
}

export type SettlementCertificateRecord = {
  readonly certificateId: string;
  readonly claimId: string;
  readonly institutionId: string;
  readonly operation: 'ISSUE' | 'TRANSFER' | 'REDEEM' | 'CONDITIONAL_PAYMENT' | 'RECONCILIATION';
  readonly capsuleCommitmentId: string;
  readonly certificateDigest: string;
  readonly evidenceVaultRef: string;
  readonly issuedAtUtc: UtcInstant;
  readonly atlasProfile: 'SIMULATION';
};

export type ReconciliationOutcome = {
  readonly institutionId: string;
  readonly asOfUtc: UtcInstant;
  readonly authoritativeOutstandingMinorUnits: bigint;
  readonly claimLedgerOutstandingMinorUnits: bigint;
  readonly matched: boolean;
  readonly mismatchMinorUnits: bigint;
  readonly claimCount: number;
};