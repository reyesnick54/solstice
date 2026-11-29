import type { InternationalPaymentCorridorRecord, InternationalPaymentIntent } from './types.ts';

export type CorridorComplianceDecision = {
  readonly permitted: boolean;
  readonly reason: string;
  readonly sealedEvidenceRefs: readonly string[];
};

export function evaluateCorridorCompliance(
  corridor: InternationalPaymentCorridorRecord,
  intent: InternationalPaymentIntent,
): CorridorComplianceDecision {
  if (corridor.activationStatus !== 'SIMULATION_ACTIVE') {
    return Object.freeze({
      permitted: false,
      reason: 'corridor_not_active',
      sealedEvidenceRefs: Object.freeze([]),
    });
  }
  if (!corridor.transactionPurposeRestrictions.includes(intent.transactionPurpose)) {
    return Object.freeze({
      permitted: false,
      reason: 'purpose_not_permitted_on_corridor',
      sealedEvidenceRefs: Object.freeze([]),
    });
  }
  const evidence = intent.complianceEvidence;
  if (!evidence.sanctionsCleared || !evidence.amlCleared) {
    return Object.freeze({
      permitted: false,
      reason: 'compliance_screening_incomplete',
      sealedEvidenceRefs: Object.freeze(evidence.evidenceRefs),
    });
  }
  if (
    corridor.requiredComplianceEvidence.includes('TRAVEL_RULE') &&
    !evidence.travelRuleSatisfied
  ) {
    return Object.freeze({
      permitted: false,
      reason: 'travel_rule_evidence_required',
      sealedEvidenceRefs: Object.freeze(evidence.evidenceRefs),
    });
  }
  const amountMinor = intent.sourceAmount.minorUnits;
  if (amountMinor < corridor.minimumTransferMinor || amountMinor > corridor.maximumTransferMinor) {
    return Object.freeze({
      permitted: false,
      reason: 'amount_outside_corridor_limits',
      sealedEvidenceRefs: Object.freeze(evidence.evidenceRefs),
    });
  }
  return Object.freeze({
    permitted: true,
    reason: 'corridor_compliance_ok',
    sealedEvidenceRefs: Object.freeze(evidence.evidenceRefs),
  });
}