import { vdelObjectCommitment } from './crypto.ts';
import type { DeliveryEvidencePolicy } from './types.ts';
import { evidenceSourcePartyTrust, type DeliveryEvidenceSourceKind, type EvidencePartyTrust } from './taxonomy.ts';

export function buildDeliveryEvidencePolicy(input: {
  readonly policyId: string;
  readonly requiredEvidenceSources: readonly DeliveryEvidenceSourceKind[];
  readonly requiredIndependentSourceParties: number;
  readonly minimumEvidenceFreshnessSeconds: number;
  readonly permittedMeasurementToleranceRatio: string;
  readonly requiredSignatureKinds: readonly DeliveryEvidenceSourceKind[];
  readonly conflictResolutionRule: DeliveryEvidencePolicy['conflictResolutionRule'];
  readonly partialDeliveryRule: DeliveryEvidencePolicy['partialDeliveryRule'];
  readonly manualReviewConditions: readonly string[];
}): DeliveryEvidencePolicy {
  const body = {
    policyId: input.policyId,
    requiredEvidenceSources: [...input.requiredEvidenceSources].sort(),
    requiredIndependentSourceParties: String(input.requiredIndependentSourceParties),
    minimumEvidenceFreshnessSeconds: String(input.minimumEvidenceFreshnessSeconds),
    permittedMeasurementToleranceRatio: input.permittedMeasurementToleranceRatio,
    requiredSignatureKinds: [...input.requiredSignatureKinds].sort(),
    conflictResolutionRule: input.conflictResolutionRule,
    partialDeliveryRule: input.partialDeliveryRule,
    manualReviewConditions: [...input.manualReviewConditions],
  };
  return Object.freeze({
    policyId: input.policyId,
    requiredEvidenceSources: input.requiredEvidenceSources,
    requiredIndependentSourceParties: input.requiredIndependentSourceParties,
    minimumEvidenceFreshnessSeconds: input.minimumEvidenceFreshnessSeconds,
    permittedMeasurementToleranceRatio: input.permittedMeasurementToleranceRatio,
    requiredSignatureKinds: input.requiredSignatureKinds,
    conflictResolutionRule: input.conflictResolutionRule,
    partialDeliveryRule: input.partialDeliveryRule,
    manualReviewConditions: input.manualReviewConditions,
    policyCommitmentId: vdelObjectCommitment(body),
  });
}

export function distinctIndependentParties(sources: readonly DeliveryEvidenceSourceKind[]): Set<EvidencePartyTrust> {
  const parties = new Set<EvidencePartyTrust>();
  for (const kind of sources) {
    const trust = evidenceSourcePartyTrust(kind);
    if (trust === 'INDEPENDENT' || trust === 'INSTITUTIONAL') {
      parties.add(trust);
    }
  }
  return parties;
}

export function policyRequiresManualReview(policy: DeliveryEvidencePolicy, trigger: string): boolean {
  return policy.manualReviewConditions.includes(trigger);
}