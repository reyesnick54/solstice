/**
 * Settlement Certificate Protocol (simulation) — verifiable settlement receipts.
 */

import { sha256Hex } from '../../../../security/src/hash.ts';
import { SFF_PROTOCOL_VERSION, sffObjectSchema } from '../../../../sff-shared-foundations/src/version.ts';
import type { AtlasSettlementCertificate } from '../../../../sff-shared-foundations/src/objects/types.ts';

export type IssueSettlementCertificateInput = {
  readonly settlementId: string;
  readonly institutionId: string;
  readonly capsuleCommitmentId: string;
  readonly evidenceVaultRef: string;
  readonly issuedAt: string;
  readonly correlationId: string;
};

export function settlementCertificateDigest(input: IssueSettlementCertificateInput): string {
  const material = [
    input.settlementId,
    input.institutionId,
    input.capsuleCommitmentId,
    input.evidenceVaultRef,
    input.issuedAt,
    input.correlationId,
  ].join('|');
  return sha256Hex(`SFF_ATLAS_SETTLEMENT_CERTIFICATE_V1:${material}`);
}

export function issueAtlasSettlementCertificate(input: IssueSettlementCertificateInput): AtlasSettlementCertificate {
  const certificateDigest = settlementCertificateDigest(input);
  return Object.freeze({
    protocolVersion: SFF_PROTOCOL_VERSION,
    schema: sffObjectSchema('atlas-settlement-certificate'),
    objectId: `asc:${input.settlementId}`,
    correlationId: input.correlationId,
    atlasProfile: 'SIMULATION',
    capsuleCommitmentId: input.capsuleCommitmentId,
    certificateDigest,
    issuedAt: input.issuedAt,
  });
}

export function verifyAtlasSettlementCertificate(
  certificate: AtlasSettlementCertificate,
  input: IssueSettlementCertificateInput,
): boolean {
  if (certificate.atlasProfile !== 'SIMULATION') {
    return false;
  }
  if (certificate.capsuleCommitmentId !== input.capsuleCommitmentId) {
    return false;
  }
  return certificate.certificateDigest === settlementCertificateDigest(input);
}