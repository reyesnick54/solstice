import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import { commitCanonical } from '@solstice/sunrey-chain';

export { commitCanonical };

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

export function atlasConditionalCapsuleCommitmentId(settlementId: string, selectedOptionId: string): string {
  return sha256Hex(`SFF_SETTLEMENT_CAPSULE_V1:${settlementId}:${selectedOptionId}`).slice(0, 32);
}

export function escSimulationHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function escSimulationVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(escSimulationHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}