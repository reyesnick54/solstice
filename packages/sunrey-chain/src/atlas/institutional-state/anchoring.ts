import { commitCanonical } from '../../hash.ts';
import { createEvidenceCommitment, evidenceBundleMerkleRoot } from '../../evidence-commitments/index.ts';

import type { AnchorBatchInput, AnchorBatchRecord, AtlasAnchoringConfig, InstitutionalStateCommitment } from './types.ts';
import { ATLAS_DEFAULT_ANCHORING_CONFIG } from './constants.ts';

export function resolveAnchoringConfig(
  overrides: Partial<AtlasAnchoringConfig> = {},
): AtlasAnchoringConfig {
  return Object.freeze({
    batchIntervalMs: overrides.batchIntervalMs ?? ATLAS_DEFAULT_ANCHORING_CONFIG.batchIntervalMs,
    maxBatchSize: overrides.maxBatchSize ?? ATLAS_DEFAULT_ANCHORING_CONFIG.maxBatchSize,
    anchorWhenChainUnavailable:
      overrides.anchorWhenChainUnavailable ?? ATLAS_DEFAULT_ANCHORING_CONFIG.anchorWhenChainUnavailable,
  });
}

export function shouldAnchorBatch(
  config: AtlasAnchoringConfig,
  pendingCount: number,
  elapsedMs: number,
  chainAvailable: boolean,
): boolean {
  if (!chainAvailable && !config.anchorWhenChainUnavailable) {
    return false;
  }
  if (pendingCount >= config.maxBatchSize) {
    return true;
  }
  return pendingCount > 0 && elapsedMs >= config.batchIntervalMs;
}

export function buildAnchorBatchRecord(
  input: AnchorBatchInput,
  chainAvailable: boolean,
): AnchorBatchRecord {
  const commitmentHashes = input.commitments.map((row) => row.commitmentHash);
  const entries = input.commitments.map((row) =>
    createEvidenceCommitment({
      evidenceId: `atlas:${row.institutionId}:${row.snapshotId}`,
      evidenceType: 'ATLAS_INSTITUTIONAL_STATE',
      contentHash: row.commitmentHash,
      provenanceHash: row.sourceEvidenceRoot,
      issuerProvider: `institution:${row.institutionId}`,
      temporalRef: input.sealedAt,
      verification: {
        verificationMethod: 'atlas-sandbox-anchor',
        verificationState: 'SEALED',
        policyVersion: 'atlas.v1',
        verifierRef: 'sunrey-chain.simulation',
      },
    }),
  );
  const evidenceBundleRoot = evidenceBundleMerkleRoot(
    entries.map((entry) =>
      Object.freeze({
        commitment: entry,
        role: 'SUPPORTING' as const,
      }),
    ),
  );
  const anchorRoot = commitCanonical({
    domain: 'sunrey.atlas.anchor-batch.v1',
    commitmentHashes: [...commitmentHashes].sort(),
    evidenceBundleRoot,
    sealedAt: input.sealedAt,
  });
  return Object.freeze({
    batchId: commitCanonical({ domain: 'sunrey.atlas.anchor-batch.id.v1', anchorRoot }),
    anchorRoot,
    commitmentHashes: Object.freeze(commitmentHashes),
    evidenceBundleRoot,
    sealedAt: input.sealedAt,
    chainAvailable,
  });
}

export function verifyAnchorBatchRecord(
  record: AnchorBatchRecord,
  commitments: readonly InstitutionalStateCommitment[],
): boolean {
  const rebuilt = buildAnchorBatchRecord(
    { commitments, sealedAt: record.sealedAt },
    record.chainAvailable,
  );
  return rebuilt.anchorRoot === record.anchorRoot && rebuilt.evidenceBundleRoot === record.evidenceBundleRoot;
}