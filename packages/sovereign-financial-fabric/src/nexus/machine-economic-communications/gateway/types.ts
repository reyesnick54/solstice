/**
 * Machine gateway adapters translate legacy industrial transports into NEXUS economic messages.
 * Adapters never expose industrial control planes to public NEXUS relays.
 */

export const GATEWAY_TRANSPORT_KINDS = ['MQTT_SIMULATED', 'OPC_UA_SIMULATED', 'HTTPS_SIMULATED'] as const;

export type GatewayTransportKind = (typeof GATEWAY_TRANSPORT_KINDS)[number];

export type GatewayTrustAssumptions = {
  readonly transport: GatewayTransportKind;
  readonly industrialControlNetworkIsolated: true;
  readonly economicPlaneOnly: true;
  readonly requiresOperatorGatewayEnrollment: boolean;
  readonly signedEgressOnly: boolean;
};

export const GATEWAY_TRUST_BY_TRANSPORT: Record<GatewayTransportKind, GatewayTrustAssumptions> = Object.freeze({
  MQTT_SIMULATED: Object.freeze({
    transport: 'MQTT_SIMULATED',
    industrialControlNetworkIsolated: true,
    economicPlaneOnly: true,
    requiresOperatorGatewayEnrollment: true,
    signedEgressOnly: true,
  }),
  OPC_UA_SIMULATED: Object.freeze({
    transport: 'OPC_UA_SIMULATED',
    industrialControlNetworkIsolated: true,
    economicPlaneOnly: true,
    requiresOperatorGatewayEnrollment: true,
    signedEgressOnly: true,
  }),
  HTTPS_SIMULATED: Object.freeze({
    transport: 'HTTPS_SIMULATED',
    industrialControlNetworkIsolated: true,
    economicPlaneOnly: true,
    requiresOperatorGatewayEnrollment: true,
    signedEgressOnly: true,
  }),
});

export type GatewayIngressFrame = {
  readonly transport: GatewayTransportKind;
  readonly gatewayId: string;
  readonly sourceTopicOrNode: string;
  readonly receivedAt: string;
  readonly opaquePayloadUtf8: string;
  readonly economicExtractionOnly: true;
};