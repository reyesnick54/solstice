import { M2M_FORBIDDEN_MESSAGE_EFFECTS } from './constants.ts';
import type { MachineEconomicMessageEnvelope } from './types.ts';

const FORBIDDEN_PAYLOAD_KEYS = [
  'safetyInterlock',
  'plcCommand',
  'operationalSetpoint',
  'executionAuthority',
  'journalPosting',
  'mintQuantity',
  'controlCommand',
] as const;

export type SeparationGuardResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string; readonly reason: string };

export function assertEconomicPlaneOnly(envelope: MachineEconomicMessageEnvelope): SeparationGuardResult {
  if (envelope.communicationPlane !== 'ECONOMIC_COMMUNICATION') {
    return {
      ok: false,
      code: 'WRONG_COMMUNICATION_PLANE',
      reason: 'Machine economic messages must stay on the economic communication plane',
    };
  }
  if (envelope.settlementAuthorization !== false || envelope.nativeMintAuthorization !== false) {
    return {
      ok: false,
      code: 'UNAUTHORIZED_FINANCIAL_AUTHORITY',
      reason: 'Machine envelopes cannot carry settlement or mint authorization',
    };
  }
  const serialized = JSON.stringify(envelope.payload).toLowerCase();
  for (const effect of M2M_FORBIDDEN_MESSAGE_EFFECTS) {
    if (serialized.includes(effect.toLowerCase())) {
      return {
        ok: false,
        code: 'FORBIDDEN_MESSAGE_EFFECT',
        reason: `Payload hints at forbidden effect ${effect}`,
      };
    }
  }
  for (const key of FORBIDDEN_PAYLOAD_KEYS) {
    const keyLower = key.toLowerCase();
    if (serialized.includes(`"${keyLower}"`) || serialized.includes(keyLower)) {
      return {
        ok: false,
        code: 'PHYSICAL_OR_FINANCIAL_CONTROL_SIGNAL',
        reason: `Payload must not include industrial control or financial authority field ${key}`,
      };
    }
  }
  return { ok: true };
}