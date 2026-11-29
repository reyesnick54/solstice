import { createHmac, timingSafeEqual } from 'node:crypto';

import { domainSeparatedSffHash, objectCommitmentId, protocolRecordToCanonical } from '@solstice/sff-shared-foundations';

import { VDEL_COMMITMENT_DOMAIN, VDEL_SIGNATURE_DOMAIN } from './constants.ts';

export function vdelSimulationHmacHex(secretUtf8: string, payload: string): string {
  return createHmac('sha256', Buffer.from(secretUtf8, 'utf8')).update(payload, 'utf8').digest('hex');
}

export function vdelSimulationVerifyHmac(secretUtf8: string, payload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const expected = Buffer.from(vdelSimulationHmacHex(secretUtf8, payload), 'hex');
  const actual = Buffer.from(signatureHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function vdelObjectCommitment(record: Record<string, unknown>): string {
  return objectCommitmentId(VDEL_COMMITMENT_DOMAIN, record);
}

export function vdelDomainHash(record: Record<string, unknown>): string {
  return domainSeparatedSffHash(VDEL_SIGNATURE_DOMAIN, protocolRecordToCanonical(record));
}

export function attestationSignatureMaterial(input: {
  readonly attestationId: string;
  readonly agreementRef: string;
  readonly reportedDeliveryQuantity: string;
  readonly measurementPeriodStart: string;
  readonly measurementPeriodEnd: string;
  readonly evidenceSource: string;
}): string {
  return JSON.stringify({
    domain: VDEL_SIGNATURE_DOMAIN,
    ...input,
    isNotExecutionAuthority: true,
    isNotMonetaryIssuance: true,
  });
}