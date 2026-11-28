import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Sandbox-only HMAC helpers for institutional attestation rehearsal.
 * Not a second Execution Authority or production HSM path.
 */
export function atlasSimulationHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function atlasSimulationVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(atlasSimulationHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}