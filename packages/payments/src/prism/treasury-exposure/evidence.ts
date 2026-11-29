import type { TreasuryStressReport, TreasuryExposureSnapshot } from './types.ts';

export type PrismEvidenceSealPort = {
  seal(kind: string, payload: unknown): { readonly evidenceId: string };
};

export function sealTreasuryStressEvidence(vault: PrismEvidenceSealPort, report: TreasuryStressReport): string {
  return vault.seal('PrismTreasuryStressReport', report).evidenceId;
}

export function sealTreasuryExposureSnapshotEvidence(
  vault: PrismEvidenceSealPort,
  snapshot: TreasuryExposureSnapshot,
): string {
  return vault.seal('PrismTreasuryExposureSnapshot', {
    snapshotId: snapshot.snapshotId,
    digestSha256: snapshot.digestSha256,
    sealedAt: snapshot.sealedAt,
    priorSnapshotId: snapshot.priorSnapshotId,
  }).evidenceId;
}