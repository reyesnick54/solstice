import { commitCanonical } from '../../hash.ts';
import { createEvidenceCommitment, evidenceBundleMerkleRoot } from '../../evidence-commitments/index.ts';

import type { AtlasSettlementCertificate } from './types.ts';

export type AscAnchorRecord = {
  readonly anchorId: string;
  readonly certificateId: string;
  readonly certificateBindingCommitment: string;
  readonly evidenceBundleRoot: string;
  readonly sealedAt: string;
  readonly chainAvailable: boolean;
  readonly anchorRoot: string;
};

export function buildAscAnchorRecord(
  certificate: AtlasSettlementCertificate,
  sealedAt: string,
  chainAvailable: boolean,
): AscAnchorRecord {
  const entry = createEvidenceCommitment({
    evidenceId: `asc:${certificate.certificateId}`,
    evidenceType: 'ATLAS_SETTLEMENT_CERTIFICATE',
    contentHash: certificate.certificateBindingCommitment,
    provenanceHash: certificate.evidenceBundleRoot,
    issuerProvider: `credential:${certificate.issuerCredentialId}`,
    temporalRef: sealedAt,
    verification: {
      verificationMethod: 'atlas-asc-sandbox-anchor',
      verificationState: 'SEALED',
      policyVersion: 'atlas.asc.v1',
      verifierRef: 'sunrey-chain.simulation',
    },
  });
  const evidenceBundleRoot = evidenceBundleMerkleRoot([
    Object.freeze({ commitment: entry, role: 'SUPPORTING' as const }),
  ]);
  const anchorRoot = commitCanonical({
    domain: 'sunrey.atlas.asc.anchor.v1',
    certificateId: certificate.certificateId,
    certificateBindingCommitment: certificate.certificateBindingCommitment,
    evidenceBundleRoot,
    sealedAt,
    chainAvailable,
  });
  return Object.freeze({
    anchorId: commitCanonical({ domain: 'sunrey.atlas.asc.anchor.id.v1', anchorRoot }),
    certificateId: certificate.certificateId,
    certificateBindingCommitment: certificate.certificateBindingCommitment,
    evidenceBundleRoot,
    sealedAt,
    chainAvailable,
    anchorRoot,
  });
}

export function verifyAscAnchorRecord(record: AscAnchorRecord, certificate: AtlasSettlementCertificate): boolean {
  const rebuilt = buildAscAnchorRecord(certificate, record.sealedAt, record.chainAvailable);
  return rebuilt.anchorRoot === record.anchorRoot && rebuilt.evidenceBundleRoot === record.evidenceBundleRoot;
}