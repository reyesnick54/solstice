export const REYBEAM_GATEWAY_REFUSAL_CODES = Object.freeze([
  'AUTH_REQUIRED',
  'DEVICE_BINDING_REQUIRED',
  'DEVICE_BINDING_MISMATCH',
  'CAPABILITY_REQUIRED',
  'CAPABILITY_MALFORMED',
  'CAPABILITY_EXPIRED',
  'CAPABILITY_REVOKED',
  'CAPABILITY_SIGNATURE_INVALID',
  'CAPABILITY_ACTION_DENIED',
  'CAPABILITY_SUBJECT_MISMATCH',
  'RATE_LIMITED',
  'KILL_SWITCH_ACTIVE',
] as const);

export type ReyBeamGatewayRefusalCode = (typeof REYBEAM_GATEWAY_REFUSAL_CODES)[number];

export type ReyBeamGatewayRefusal = {
  readonly code: ReyBeamGatewayRefusalCode;
  readonly message: string;
  readonly retryAfterMs?: number;
};

export function refuse(
  code: ReyBeamGatewayRefusalCode,
  message: string,
  retryAfterMs?: number,
): ReyBeamGatewayRefusal {
  return Object.freeze({
    code,
    message,
    ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
  });
}