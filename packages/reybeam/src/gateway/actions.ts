/** ReyBeam HTTP gateway actions (Wave 5). Infrastructure maps routes to these actions. */
export const REYBEAM_GATEWAY_ACTIONS = Object.freeze([
  'MESSAGING_SEND',
  'MESSAGING_READ',
  'TRANSFER_PROPOSE',
  'TRANSFER_SETTLE_REQUEST',
  'MAILBOX_SYNC',
  'TRANSPORT_RELAY',
] as const);

export type ReyBeamGatewayAction = (typeof REYBEAM_GATEWAY_ACTIONS)[number];

export function isReyBeamGatewayAction(value: string): value is ReyBeamGatewayAction {
  return (REYBEAM_GATEWAY_ACTIONS as readonly string[]).includes(value);
}