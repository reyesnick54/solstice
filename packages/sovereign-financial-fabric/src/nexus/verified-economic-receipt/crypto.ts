import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { domainSeparatedSffHash, objectCommitmentId, protocolRecordToCanonical } from '@solstice/sff-shared-foundations';

import { VER_HIDING_DOMAIN, VER_SIGNATURE_DOMAIN } from './constants.ts';

export function verSimulationHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function verSimulationVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(verSimulationHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function verObjectCommitment(domain: typeof VER_HIDING_DOMAIN, record: Record<string, unknown>): string {
  return objectCommitmentId(domain, record);
}

export function verDomainHash(domain: typeof VER_HIDING_DOMAIN, record: Record<string, unknown>): string {
  return domainSeparatedSffHash(domain, protocolRecordToCanonical(record));
}

/** Salted hiding commitment — avoids predictable low-entropy hashes of sensitive fields. */
export function verHidingCommitment(salt: string, fieldKind: string, payloadUtf8: string): string {
  if (!salt || salt.length < 16) {
    throw new Error('hiding salt must be at least 16 characters');
  }
  const innerDigest = verSimulationHmacHex(salt, payloadUtf8);
  return verDomainHash(VER_HIDING_DOMAIN, {
    kind: 'HIDING_COMMITMENT',
    fieldKind,
    saltFingerprint: verSimulationHmacHex('ver-salt-fp', salt).slice(0, 32),
    payloadDigest: innerDigest,
  });
}

export function verRandomHidingSalt(): string {
  return randomBytes(32).toString('hex');
}

export function verSignatureDomainMaterial(record: Record<string, unknown>): string {
  return JSON.stringify({
    domain: VER_SIGNATURE_DOMAIN,
    ...record,
    isNotExecutionAuthority: true,
    isNotFinancialMutation: true,
  });
}