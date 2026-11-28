import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { SettlementPredicateKind } from './taxonomy.ts';
import type { AuthenticatedEvidenceRef, SettlementPredicate } from './types.ts';
import type { AtlasSettlementLegId } from './ids.ts';

export type PredicateEvaluationContext = {
  readonly now: UtcInstant;
  readonly reservationEvidenceRefs: readonly AuthenticatedEvidenceRef[];
  readonly counterpartyCredentialEvidenceRefs: readonly AuthenticatedEvidenceRef[];
  readonly deliveryEvidenceRefs: readonly AuthenticatedEvidenceRef[];
  readonly contractualAuthorizationRefs: readonly AuthenticatedEvidenceRef[];
  readonly policyEligibilityRefs: readonly AuthenticatedEvidenceRef[];
  readonly institutionalApprovalRefs: readonly AuthenticatedEvidenceRef[];
  readonly blockchainFinalityRefs: readonly AuthenticatedEvidenceRef[];
  readonly externalPaymentConfirmationRefs: readonly AuthenticatedEvidenceRef[];
};

const EVIDENCE_BY_KIND: Record<SettlementPredicateKind, keyof PredicateEvaluationContext> = {
  VERIFIED_FUNDS_RESERVATION: 'reservationEvidenceRefs',
  VALID_COUNTERPARTY_CREDENTIALS: 'counterpartyCredentialEvidenceRefs',
  CONFIRMED_DELIVERY_EVIDENCE: 'deliveryEvidenceRefs',
  VALID_CONTRACTUAL_AUTHORIZATION: 'contractualAuthorizationRefs',
  POLICY_ELIGIBILITY: 'policyEligibilityRefs',
  REQUIRED_INSTITUTIONAL_APPROVAL: 'institutionalApprovalRefs',
  REQUIRED_BLOCKCHAIN_FINALITY: 'blockchainFinalityRefs',
  REQUIRED_EXTERNAL_PAYMENT_CONFIRMATION: 'externalPaymentConfirmationRefs',
};

function requiredEvidenceKinds(kind: SettlementPredicateKind): readonly string[] {
  switch (kind) {
    case 'VERIFIED_FUNDS_RESERVATION':
      return Object.freeze(['ATLAS_SPENDABILITY_DECISION', 'ATLAS_FUNDS_RESERVATION']);
    case 'VALID_COUNTERPARTY_CREDENTIALS':
      return Object.freeze(['COUNTERPARTY_CREDENTIAL_ATTESTATION']);
    case 'CONFIRMED_DELIVERY_EVIDENCE':
      return Object.freeze(['DELIVERY_CONFIRMATION_EVIDENCE']);
    case 'VALID_CONTRACTUAL_AUTHORIZATION':
      return Object.freeze(['CONTRACTUAL_AUTHORIZATION_EVIDENCE']);
    case 'POLICY_ELIGIBILITY':
      return Object.freeze(['INSTITUTIONAL_POLICY_COMPILATION']);
    case 'REQUIRED_INSTITUTIONAL_APPROVAL':
      return Object.freeze(['INSTITUTIONAL_APPROVAL_EVIDENCE']);
    case 'REQUIRED_BLOCKCHAIN_FINALITY':
      return Object.freeze(['CHAIN_FINALITY_EVIDENCE']);
    case 'REQUIRED_EXTERNAL_PAYMENT_CONFIRMATION':
      return Object.freeze(['EXTERNAL_PAYMENT_CONFIRMATION']);
    default:
      return Object.freeze([]);
  }
}

function evidenceMatchesKind(ref: AuthenticatedEvidenceRef, requiredKinds: readonly string[]): boolean {
  return requiredKinds.includes(ref.evidenceKind);
}

export function evaluateSettlementPredicates(
  predicateKinds: readonly SettlementPredicateKind[],
  legId: AtlasSettlementLegId | null,
  ctx: PredicateEvaluationContext,
): readonly SettlementPredicate[] {
  return predicateKinds.map((kind, index) => {
    const field = EVIDENCE_BY_KIND[kind];
    const refs = ctx[field] as readonly AuthenticatedEvidenceRef[];
    const required = requiredEvidenceKinds(kind);
    const matched = refs.filter((r) => evidenceMatchesKind(r, required));
    const satisfied = matched.length > 0 && matched.every((r) => r.evidenceRef.length > 0);
    return Object.freeze({
      predicateId: `spred_${legId ?? 'instruction'}_${index}`,
      kind,
      legId,
      requiredEvidenceKinds: required,
      satisfiedEvidenceRefs: Object.freeze([...matched]),
      satisfied,
    });
  });
}

export function allPredicatesSatisfied(predicates: readonly SettlementPredicate[]): boolean {
  return predicates.every((p) => p.satisfied);
}