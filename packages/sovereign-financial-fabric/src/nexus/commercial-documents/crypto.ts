import { createHmac, timingSafeEqual } from 'node:crypto';

import {
  domainSeparatedSffHash,
  objectCommitmentId,
  protocolRecordToCanonical,
  type SffHashDomain,
} from '@solstice/sff-shared-foundations';

export type PcdCommitmentDomain = Extract<
  SffHashDomain,
  | 'SFF_NEXUS_SIGNED_INVOICE_V1'
  | 'SFF_NEXUS_COMMERCIAL_AGREEMENT_V1'
  | 'SFF_NEXUS_SIGNED_PAYMENT_REQUEST_V1'
  | 'SFF_NEXUS_COMMERCIAL_ATTACHMENT_V1'
>;

export function pcdSimulationHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function pcdSimulationVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(pcdSimulationHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function pcdObjectCommitment(domain: PcdCommitmentDomain, record: Record<string, unknown>): string {
  return objectCommitmentId(domain, record);
}

export function pcdDomainHash(domain: PcdCommitmentDomain, record: Record<string, unknown>): string {
  return domainSeparatedSffHash(domain, protocolRecordToCanonical(record));
}

export function pcdEncryptedAttachmentCommitment(salt: string, ciphertextRef: string, sizeBytes: number): string {
  return pcdDomainHash('SFF_NEXUS_COMMERCIAL_ATTACHMENT_V1', {
    kind: 'ATTACHMENT_COMMITMENT',
    salt,
    ciphertextRef,
    sizeBytes,
    digest: pcdSimulationHmacHex(salt, `${ciphertextRef}:${sizeBytes}`),
  });
}