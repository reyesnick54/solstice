import type { Brand } from '../../../domain/src/brand.ts';

export type SpendabilityDecisionId = Brand<string, 'SpendabilityDecisionId'>;
export type SpendabilityRequestId = Brand<string, 'SpendabilityRequestId'>;
export type SpendabilityReservationId = Brand<string, 'SpendabilityReservationId'>;

export function asSpendabilityDecisionId(value: string): SpendabilityDecisionId {
  return value as SpendabilityDecisionId;
}

export function asSpendabilityRequestId(value: string): SpendabilityRequestId {
  return value as SpendabilityRequestId;
}

export function asSpendabilityReservationId(value: string): SpendabilityReservationId {
  return value as SpendabilityReservationId;
}

export type InstitutionId = Brand<string, 'AtlasInstitutionId'>;
export type TenantId = Brand<string, 'AtlasTenantId'>;
export type PseudonymousAccountRef = Brand<string, 'AtlasPseudonymousAccountRef'>;
export type InstitutionalObservationId = Brand<string, 'AtlasInstitutionalObservationId'>;
export type AccountStateVersionId = Brand<string, 'AtlasAccountStateVersionId'>;
export type LedgerTwinSnapshotId = Brand<string, 'AtlasLedgerTwinSnapshotId'>;
export type EvidenceRefId = Brand<string, 'AtlasEvidenceRefId'>;

export function asInstitutionId(value: string): InstitutionId {
  return value as InstitutionId;
}

export function asTenantId(value: string): TenantId {
  return value as TenantId;
}

export function asPseudonymousAccountRef(value: string): PseudonymousAccountRef {
  return value as PseudonymousAccountRef;
}

export function asInstitutionalObservationId(value: string): InstitutionalObservationId {
  return value as InstitutionalObservationId;
}

export function asAccountStateVersionId(value: string): AccountStateVersionId {
  return value as AccountStateVersionId;
}

export function asLedgerTwinSnapshotId(value: string): LedgerTwinSnapshotId {
  return value as LedgerTwinSnapshotId;
}

export function asEvidenceRefId(value: string): EvidenceRefId {
  return value as EvidenceRefId;
}