/**
 * Typed machine economic messages for NEXUS M2M protocol (SFF3-045).
 */

export const MACHINE_ECONOMIC_MESSAGE_TYPES = [
  'MACHINE_HEARTBEAT',
  'MACHINE_CAPABILITY_ADVERTISEMENT',
  'PRODUCTIVE_CAPACITY_UPDATE',
  'RESOURCE_AVAILABILITY_UPDATE',
  'SERVICE_REQUEST',
  'SERVICE_QUOTE',
  'CAPACITY_RESERVATION_REQUEST',
  'CAPACITY_RESERVATION_CONFIRMATION',
  'SERVICE_START_CONFIRMATION',
  'SERVICE_PROGRESS_REPORT',
  'METERED_USAGE_REPORT',
  'SERVICE_COMPLETION_REPORT',
  'SERVICE_EXCEPTION',
  'DELIVERY_ATTESTATION',
  'SETTLEMENT_RECEIPT_REFERENCE',
] as const;

export type MachineEconomicMessageType = (typeof MACHINE_ECONOMIC_MESSAGE_TYPES)[number];

export const MACHINE_COMMUNICATION_TYPES = [
  'TELEMETRY',
  'CAPACITY_ADVERTISEMENT',
  'COMMERCIAL_NEGOTIATION',
  'RESERVATION',
  'METERING',
  'DELIVERY_EVIDENCE',
  'SETTLEMENT_REFERENCE',
] as const;

export type MachineCommunicationType = (typeof MACHINE_COMMUNICATION_TYPES)[number];

export const PERMITTED_COMMERCIAL_OPERATIONS = [
  'OFFER_CAPACITY',
  'REQUEST_QUOTE',
  'RESERVE_CAPACITY',
  'REPORT_METERED_USAGE',
  'ATTEST_DELIVERY',
  'REFER_SETTLEMENT_EVIDENCE',
] as const;

export type PermittedCommercialOperation = (typeof PERMITTED_COMMERCIAL_OPERATIONS)[number];

export type MachineMessageTypeRegistryEntry = {
  readonly messageType: MachineEconomicMessageType;
  readonly communicationPlane: 'ECONOMIC_COMMUNICATION';
  readonly defaultCommunicationType: MachineCommunicationType;
  readonly mayTriggerSettlement: false;
  readonly mayMintNativeAsset: false;
  readonly requiresDeviceSignature: boolean;
  readonly requiresMandateBinding: boolean;
};

function entry(
  messageType: MachineEconomicMessageType,
  defaultCommunicationType: MachineCommunicationType,
  requiresMandateBinding: boolean,
): MachineMessageTypeRegistryEntry {
  return Object.freeze({
    messageType,
    communicationPlane: 'ECONOMIC_COMMUNICATION',
    defaultCommunicationType,
    mayTriggerSettlement: false,
    mayMintNativeAsset: false,
    requiresDeviceSignature: true,
    requiresMandateBinding,
  });
}

export const MACHINE_MESSAGE_TYPE_REGISTRY: Record<MachineEconomicMessageType, MachineMessageTypeRegistryEntry> =
  Object.freeze({
    MACHINE_HEARTBEAT: entry('MACHINE_HEARTBEAT', 'TELEMETRY', false),
    MACHINE_CAPABILITY_ADVERTISEMENT: entry('MACHINE_CAPABILITY_ADVERTISEMENT', 'CAPACITY_ADVERTISEMENT', true),
    PRODUCTIVE_CAPACITY_UPDATE: entry('PRODUCTIVE_CAPACITY_UPDATE', 'CAPACITY_ADVERTISEMENT', true),
    RESOURCE_AVAILABILITY_UPDATE: entry('RESOURCE_AVAILABILITY_UPDATE', 'CAPACITY_ADVERTISEMENT', false),
    SERVICE_REQUEST: entry('SERVICE_REQUEST', 'COMMERCIAL_NEGOTIATION', true),
    SERVICE_QUOTE: entry('SERVICE_QUOTE', 'COMMERCIAL_NEGOTIATION', true),
    CAPACITY_RESERVATION_REQUEST: entry('CAPACITY_RESERVATION_REQUEST', 'RESERVATION', true),
    CAPACITY_RESERVATION_CONFIRMATION: entry('CAPACITY_RESERVATION_CONFIRMATION', 'RESERVATION', true),
    SERVICE_START_CONFIRMATION: entry('SERVICE_START_CONFIRMATION', 'METERING', true),
    SERVICE_PROGRESS_REPORT: entry('SERVICE_PROGRESS_REPORT', 'METERING', false),
    METERED_USAGE_REPORT: entry('METERED_USAGE_REPORT', 'METERING', true),
    SERVICE_COMPLETION_REPORT: entry('SERVICE_COMPLETION_REPORT', 'DELIVERY_EVIDENCE', true),
    SERVICE_EXCEPTION: entry('SERVICE_EXCEPTION', 'TELEMETRY', false),
    DELIVERY_ATTESTATION: entry('DELIVERY_ATTESTATION', 'DELIVERY_EVIDENCE', true),
    SETTLEMENT_RECEIPT_REFERENCE: entry('SETTLEMENT_RECEIPT_REFERENCE', 'SETTLEMENT_REFERENCE', true),
  });

export function isMachineEconomicMessageType(value: string): value is MachineEconomicMessageType {
  return (MACHINE_ECONOMIC_MESSAGE_TYPES as readonly string[]).includes(value);
}