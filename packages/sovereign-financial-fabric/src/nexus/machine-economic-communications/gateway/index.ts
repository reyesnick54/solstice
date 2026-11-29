export {
  GATEWAY_TRANSPORT_KINDS,
  GATEWAY_TRUST_BY_TRANSPORT,
  type GatewayIngressFrame,
  type GatewayTransportKind,
  type GatewayTrustAssumptions,
} from './types.ts';
export {
  createSimulatedGatewayAdapter,
  type GatewayAdapterResult,
  type MachineGatewayAdapter,
} from './adapters.ts';