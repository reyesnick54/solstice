import type { EvidenceVault } from '../../../../evidence/src/vault.ts';
import type { TreasuryStressReport, TreasuryExposureSnapshot } from './types.ts';

export function sealTreasuryStressEvidence(vault: EvidenceVault, report: TreasuryStressReport): string {
  return vault.seal('PrismTreasuryStressReport', report).evidenceId;
}

export function sealTreasuryExposureSnapshotEvidence(
  vault: EvidenceVault,
  snapshot: TreasuryExposureSnapshot,
): string {
  return vault.seal('PrismTreasuryExposureSnapshot', {
    snapshotId: snapshot.snapshotId,
    digestSha256: snapshot.digestSha256,
    sealedAt: snapshot.sealedAt,
    priorSnapshotId: snapshot.priorSnapshotId,
  }).evidenceId;
}