import type { GatewayIngressFrame, GatewayTransportKind } from './types.ts';
import type { MachineEconomicMessageEnvelope } from '../types.ts';

export type GatewayAdapterResult =
  | { readonly ok: true; readonly envelope: MachineEconomicMessageEnvelope }
  | { readonly ok: false; readonly code: string; readonly reason: string };

export type MachineGatewayAdapter = {
  readonly transport: GatewayTransportKind;
  readonly translateIngress: (frame: GatewayIngressFrame) => GatewayAdapterResult;
};

function rejectControlSignals(payloadUtf8: string): GatewayAdapterResult | null {
  const lower = payloadUtf8.toLowerCase();
  if (lower.includes('safetyinterlock') || lower.includes('plcwrite') || lower.includes('setpoint')) {
    return {
      ok: false,
      code: 'INDUSTRIAL_CONTROL_REJECTED',
      reason: 'Gateway must not forward industrial control payloads to NEXUS',
    };
  }
  return null;
}

export function createSimulatedGatewayAdapter(
  transport: GatewayTransportKind,
  bindEnvelope: (frame: GatewayIngressFrame) => MachineEconomicMessageEnvelope | null,
): MachineGatewayAdapter {
  return Object.freeze({
    transport,
    translateIngress(frame) {
      if (frame.transport !== transport) {
        return { ok: false, code: 'TRANSPORT_MISMATCH', reason: 'adapter transport mismatch' };
      }
      const rejected = rejectControlSignals(frame.opaquePayloadUtf8);
      if (rejected !== null) {
        return rejected;
      }
      const envelope = bindEnvelope(frame);
      if (envelope === null) {
        return { ok: false, code: 'UNPARSEABLE_ECONOMIC_FRAME', reason: 'no economic mapping' };
      }
      return { ok: true, envelope };
    },
  });
}