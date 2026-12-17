import { hmacSha256Hex, verifyHmacSha256Hex } from '@solstice/security';

/** Simulation-only HMAC for ReyBeam agent-capability tokens. Not Execution Authority. */
export function reyBeamGatewayHmacHex(secretUtf8: string, payload: string): string {
  return hmacSha256Hex(secretUtf8, payload);
}

export function reyBeamGatewayVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  return verifyHmacSha256Hex(secretUtf8, payload, signatureHex);
}