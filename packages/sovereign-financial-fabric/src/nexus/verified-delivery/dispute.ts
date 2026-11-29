import type { DeliveryAssuranceClassification } from './taxonomy.ts';
import type { DeliveryAttestation } from './types.ts';

export type DeliveryDisputeRecord = {
  readonly disputeId: string;
  readonly agreementRef: string;
  readonly openedAt: string;
  readonly status: 'OPEN' | 'RESOLVED' | 'ESCALATED';
  readonly conflictingAttestationIds: readonly string[];
  readonly preservedEvidenceRefs: readonly string[];
  readonly restrictedFundsHeld: boolean;
  readonly notifiedParticipants: readonly string[];
  readonly resolutionProcedureRef: string | null;
};

export function openDeliveryDispute(input: {
  readonly disputeId: string;
  readonly agreementRef: string;
  readonly openedAt: string;
  readonly attestations: readonly DeliveryAttestation[];
  readonly assurance: DeliveryAssuranceClassification;
  readonly customerRef: string;
  readonly providerRef: string;
}): DeliveryDisputeRecord {
  const shouldDispute = input.assurance === 'DISPUTED' || input.assurance === 'INSUFFICIENT_EVIDENCE';
  if (!shouldDispute) {
    throw new Error('dispute not warranted for assurance classification');
  }
  return Object.freeze({
    disputeId: input.disputeId,
    agreementRef: input.agreementRef,
    openedAt: input.openedAt,
    status: 'OPEN',
    conflictingAttestationIds: Object.freeze(input.attestations.map((a) => a.attestationId)),
    preservedEvidenceRefs: Object.freeze(
      input.attestations.flatMap((a) => [...a.supportingEvidenceRefs, a.attestationId]),
    ),
    restrictedFundsHeld: true,
    notifiedParticipants: Object.freeze([input.customerRef, input.providerRef]),
    resolutionProcedureRef: null,
  });
}

export function disputeBlocksPayment(dispute: DeliveryDisputeRecord | null): boolean {
  return dispute !== null && dispute.status === 'OPEN' && dispute.restrictedFundsHeld;
}