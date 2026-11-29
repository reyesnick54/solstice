import type { EafObservationInput, FutureWorkflowRefs, PegIntegrationRef } from './types.ts';
import type { MachineEconomicMessageEnvelope } from './types.ts';
import type { NormalizedMachineTelemetry } from './types.ts';

export function buildPegEvidenceRef(input: {
  readonly machineId: string;
  readonly productiveAssetRef: string;
  readonly envelope: MachineEconomicMessageEnvelope;
}): PegIntegrationRef {
  return Object.freeze({
    pegNodeRef: `peg:machine:${input.machineId}`,
    productiveAssetRef: input.productiveAssetRef,
    observationDigest: input.envelope.payloadCommitment,
  });
}

export function buildEafObservationInput(
  telemetry: NormalizedMachineTelemetry,
  fabricObservationRef: string,
): EafObservationInput {
  return Object.freeze({
    fabricObservationRef,
    sourceDeviceRef: telemetry.sourceDeviceRef,
    normalizedTelemetryId: telemetry.observationId,
    mayMint: false,
  });
}

export function empBridgeMessageType(messageType: string): string | null {
  const map: Record<string, string> = {
    MACHINE_CAPABILITY_ADVERTISEMENT: 'PRODUCTIVE_CAPACITY_OFFER',
    SERVICE_REQUEST: 'MACHINE_SERVICE_REQUEST',
    SERVICE_QUOTE: 'SERVICE_QUOTE',
    CAPACITY_RESERVATION_REQUEST: 'CAPACITY_RESERVATION_REQUEST',
    CAPACITY_RESERVATION_CONFIRMATION: 'CAPACITY_RESERVATION_CONFIRMATION',
    DELIVERY_ATTESTATION: 'DELIVERY_ATTESTATION',
    SETTLEMENT_RECEIPT_REFERENCE: 'SETTLEMENT_CAPSULE_REFERENCE',
  };
  return map[messageType] ?? null;
}

export function futureWorkflowRefsFromEnvelope(
  envelope: MachineEconomicMessageEnvelope,
): FutureWorkflowRefs {
  const payload = envelope.payload;
  return Object.freeze({
    capacityReservationWorkflowRef:
      payload.kind === 'CAPACITY_RESERVATION_REQUEST' || payload.kind === 'CAPACITY_RESERVATION_CONFIRMATION'
        ? payload.reservationWorkflowRef
        : null,
    deliveryVerificationWorkflowRef:
      payload.kind === 'DELIVERY_ATTESTATION' ? payload.deliveryVerificationWorkflowRef : null,
  });
}