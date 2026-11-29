import type { MachineEconomicMessageEnvelope } from './types.ts';
import type { NormalizedMachineTelemetry } from './types.ts';

const SENSITIVE_TELEMETRY_TYPES = new Set([
  'INTERNAL_TEMPERATURE_RAW',
  'PROPRIETARY_THROUGHPUT',
  'UNPUBLISHED_YIELD',
  'SAFETY_SYSTEM_STATE',
]);

export function redactSensitiveTelemetry(
  telemetry: NormalizedMachineTelemetry,
): NormalizedMachineTelemetry {
  if (!SENSITIVE_TELEMETRY_TYPES.has(telemetry.measurementType)) {
    return telemetry;
  }
  return Object.freeze({
    ...telemetry,
    measurementType: 'REDACTED_COMMERCIAL_TELEMETRY',
    measurementUncertainty: null,
    calibrationRef: null,
    observationStatus: telemetry.observationStatus === 'VERIFIED' ? 'VERIFIED' : 'PROVISIONAL',
  });
}

export function minimizeEnvelopeForRelay(envelope: MachineEconomicMessageEnvelope): MachineEconomicMessageEnvelope {
  const payload = envelope.payload;
  if (payload.kind !== 'MACHINE_CAPABILITY_ADVERTISEMENT') {
    return envelope;
  }
  return Object.freeze({
    ...envelope,
    payload: Object.freeze({
      ...payload,
      resourceConstraints: Object.freeze([]),
    }),
  });
}