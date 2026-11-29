import type { UtcInstant } from '../../../domain/src/time.ts';

/**
 * Canonical binding for institutional settlement spanning ATLAS and PRISM owners.
 * Does not grant execution authority by itself.
 */
export type InstitutionalSettlementContext = {
  readonly correlationId: string;
  readonly institutionId: string;
  readonly legalEntityId: string;
  readonly authorizedPrincipalId: string;
  readonly financialAccountRef: string;
  readonly institutionalPolicyRef: string;
  readonly financialStateEvidenceRef: string;
  readonly mandateRef: string;
  readonly sourceFinancialAsset: string;
  readonly destinationFinancialAsset: string;
  readonly approvedQuotationRef: string | null;
  readonly settlementRouteRef: string | null;
  readonly reservationReferences: readonly string[];
  readonly executionAuthorizationRef: string | null;
  readonly settlementCapsuleRef: string | null;
  readonly reconciliationEvidenceRef: string | null;
  readonly jurisdiction: string;
  readonly bindingVersion: 'sunrey.atlas-prism.isc.v1';
  readonly boundAt: UtcInstant;
};

export type IntegratedRecoveryOwnershipRecord = {
  readonly transactionRef: string;
  readonly canonicalOwner: 'ATLAS_SETTLEMENT_RESILIENCE' | 'PRISM_INFRASTRUCTURE_RC';
  readonly correlationId: string;
  readonly recoveryActionId: string | null;
  readonly duplicateSubmissionBlocked: boolean;
};

export function freezeInstitutionalSettlementContext(
  draft: Omit<InstitutionalSettlementContext, 'bindingVersion' | 'boundAt'> & {
    readonly boundAt: UtcInstant;
  },
): InstitutionalSettlementContext {
  return Object.freeze({
    ...draft,
    bindingVersion: 'sunrey.atlas-prism.isc.v1',
    reservationReferences: Object.freeze([...draft.reservationReferences]),
  });
}