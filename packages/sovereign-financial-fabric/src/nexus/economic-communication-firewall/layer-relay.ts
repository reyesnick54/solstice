import {
  validateRelayEnvelopeShape,
  verifyRelayEnvelope,
  type RelayEnvelope,
} from '../relay-fabric/envelope.ts';
import { NexusRelayAdmissionController } from '../relay-fabric/admission.ts';
import type { EcfLayerResult } from './types.ts';

export function evaluateRelayLayer(input: {
  readonly envelope: RelayEnvelope | null;
  readonly participantSecret: string | null;
  readonly participantServiceRef: string;
  readonly nowUtc: string;
  readonly nowMs: number;
  readonly relayOperatorQualified: boolean;
  readonly admission: NexusRelayAdmissionController;
}): EcfLayerResult {
  if (input.envelope === null) {
    return Object.freeze({ ok: true, layer: 'RELAY', reasonCodes: ['RELAY_SKIPPED_NO_ENVELOPE'] });
  }
  if (!input.relayOperatorQualified) {
    return Object.freeze({ ok: false, layer: 'RELAY', reasonCodes: ['RELAY_OPERATOR_DISQUALIFIED'] });
  }
  const shapeErr = validateRelayEnvelopeShape(input.envelope, input.nowUtc);
  if (shapeErr !== null) {
    return Object.freeze({ ok: false, layer: 'RELAY', reasonCodes: ['RELAY_ENVELOPE_INVALID', shapeErr] });
  }
  if (input.participantSecret !== null && !verifyRelayEnvelope(input.envelope, input.participantSecret)) {
    return Object.freeze({ ok: false, layer: 'RELAY', reasonCodes: ['RELAY_CONNECTION_AUTH_FAIL'] });
  }
  const rate = input.admission.checkRateLimit(input.participantServiceRef, input.nowMs);
  if (rate !== null) {
    return Object.freeze({ ok: false, layer: 'RELAY', reasonCodes: ['RELAY_RATE_LIMITED', rate.code] });
  }
  const replay = input.admission.detectReplay(input.envelope);
  if (replay !== null) {
    return Object.freeze({ ok: false, layer: 'RELAY', reasonCodes: ['RELAY_REPLAY_DETECTED', replay.code] });
  }
  return Object.freeze({ ok: true, layer: 'RELAY', reasonCodes: ['RELAY_TRANSPORT_OK'] });
}