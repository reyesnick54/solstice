import { createHmac, timingSafeEqual } from 'node:crypto';

import { domainSeparatedSffHash, objectCommitmentId, protocolRecordToCanonical } from '@solstice/sff-shared-foundations';

export function peiSimulationHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function peiSimulationVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(peiSimulationHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function peiObjectCommitment(domain: 'SFF_PROOF_OF_ECONOMIC_INTENT_V1', record: Record<string, unknown>): string {
  return objectCommitmentId(domain, record);
}

export function peiDomainHash(domain: 'SFF_PROOF_OF_ECONOMIC_INTENT_V1', record: Record<string, unknown>): string {
  return domainSeparatedSffHash(domain, protocolRecordToCanonical(record));
}

export function peiHidingPayloadCommitment(salt: string, payloadUtf8: string): string {
  return peiDomainHash('SFF_PROOF_OF_ECONOMIC_INTENT_V1', {
    kind: 'HIDING_PAYLOAD_COMMITMENT',
    salt,
    payloadDigest: peiSimulationHmacHex(salt, payloadUtf8),
  });
}