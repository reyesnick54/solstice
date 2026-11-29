import { createHmac, timingSafeEqual } from 'node:crypto';

import {
  domainSeparatedSffHash,
  objectCommitmentId,
  protocolRecordToCanonical,
  type SffHashDomain,
} from '@solstice/sff-shared-foundations';

/** Reuses the registered NEXUS economic message domain with productive-capacity `kind` tags. */
const DOMAIN: SffHashDomain = 'SFF_NEXUS_ECONOMIC_MESSAGE_V1';

export function productiveCapacityHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function verifyProductiveCapacityHmac(
  secretUtf8: string,
  payload: string,
  signatureHex: string,
): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(productiveCapacityHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function productiveCapacityCommitment(record: Record<string, unknown>): string {
  return objectCommitmentId(DOMAIN, record);
}

export function productiveCapacityDomainHash(record: Record<string, unknown>): string {
  return domainSeparatedSffHash(DOMAIN, protocolRecordToCanonical(record));
}