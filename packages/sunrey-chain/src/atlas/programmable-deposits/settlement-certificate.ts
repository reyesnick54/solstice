import type { UtcInstant } from '../../../../domain/src/time.ts';
import { commitCanonical } from '../../hash.ts';
import type { SettlementCertificateRecord } from './types.ts';

export function issueSettlementCertificate(input: {
  readonly claimId: string;
  readonly institutionId: string;
  readonly operation: SettlementCertificateRecord['operation'];
  readonly evidenceVaultRef: string;
  readonly issuedAtUtc: UtcInstant;
  readonly detail: Record<string, unknown>;
}): SettlementCertificateRecord {
  const capsuleCommitmentId = commitCanonical({
    domain: 'sunrey.atlas.pdc.settlement-capsule.v1',
    claimId: input.claimId,
    operation: input.operation,
    detail: input.detail,
  });
  const certificateDigest = commitCanonical({
    domain: 'sunrey.atlas.pdc.settlement-certificate.v1',
    capsuleCommitmentId,
    evidenceVaultRef: input.evidenceVaultRef,
    issuedAtUtc: input.issuedAtUtc,
  });
  return Object.freeze({
    certificateId: commitCanonical({ domain: 'sunrey.atlas.pdc.certificate.id.v1', certificateDigest }),
    claimId: input.claimId,
    institutionId: input.institutionId,
    operation: input.operation,
    capsuleCommitmentId,
    certificateDigest,
    evidenceVaultRef: input.evidenceVaultRef,
    issuedAtUtc: input.issuedAtUtc,
    atlasProfile: 'SIMULATION',
  });
}