import type { ReyBeamEvidenceVaultReadPort, ReyBeamWormEvidenceRecord } from './types.ts';

export function evidenceRecordsDigest(records: readonly ReyBeamWormEvidenceRecord[]): string {
  return records.map((row) => row.recordSha256).join('|');
}

export function assertReyBeamEvidenceVaultUnchanged(
  before: readonly ReyBeamWormEvidenceRecord[],
  after: readonly ReyBeamWormEvidenceRecord[],
): void {
  if (before.length !== after.length) {
    throw new Error(
      `evidence vault mutation detected: record count ${before.length} -> ${after.length}`,
    );
  }
  if (evidenceRecordsDigest(before) !== evidenceRecordsDigest(after)) {
    throw new Error('evidence vault mutation detected: record hashes differ');
  }
}

export function bindReyBeamEvidenceVaultReadPort(
  port: ReyBeamEvidenceVaultReadPort,
): ReyBeamEvidenceVaultReadPort {
  return Object.freeze({
    list: () => port.list(),
    verifyChain: () => port.verifyChain(),
  });
}