/**
 * Settlement Certificate Protocol (simulation) — verifiable settlement receipts.
 */

import { sha256Hex } from '../../../../security/src/hash.ts';
import { createCorrelationBundle } from '../../../../sff-shared-foundations/src/correlation/correlation.ts';
import { objectCommitmentId } from '../../../../sff-shared-foundations/src/serialization/hash.ts';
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
  const expiresAt = asUtcInstantPlus(input.issuedAt, 3_600_000);
  const correlation = createCorrelationBundle({
    bundleId: `corr:${input.correlationId}`,
    economicMessageId: `msg:${input.settlementId}`,
    userOrAgentIntentId: `intent:${input.settlementId}`,
    financialAuthorizationId: null,
    reservationId: null,
    executionId: input.settlementId,
    externalSettlementId: input.settlementId,
    accountingEntryIds: Object.freeze([]),
    evidenceIds: Object.freeze([input.evidenceVaultRef]),
    finalReceiptId: `asc:${input.settlementId}`,
    privacyClass: 'EVIDENCE_SEALED',
    createdAt: input.issuedAt,
  });
  const draft = Object.freeze({
    schema: sffObjectSchema('atlas-settlement-certificate'),
    protocolVersion: SFF_PROTOCOL_VERSION,
    objectId: `asc:${input.settlementId}`,
    commitmentId: 'pending',
    privacyClass: 'EVIDENCE_SEALED' as const,
    correlation,
    replay: Object.freeze({
      nonce: `asc-nonce-${input.settlementId}`.slice(0, 64),
      issuedAt: input.issuedAt,
      expiresAt,
    }),
    createdAt: input.issuedAt,
    atlasProfile: 'SIMULATION' as const,
    capsuleCommitmentId: input.capsuleCommitmentId,
    certificateDigest,
    issuedAt: input.issuedAt,
  });
  const commitmentId = objectCommitmentId('SFF_ATLAS_SETTLEMENT_CERTIFICATE_V1', {
    ...draft,
    commitmentId: 'pending',
  });
  return Object.freeze({ ...draft, commitmentId });
}

function asUtcInstantPlus(iso: string, offsetMs: number): string {
  return new Date(Date.parse(iso) + offsetMs).toISOString();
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