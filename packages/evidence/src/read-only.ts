import type { EvidenceRecord } from './vault.ts';
import { EvidenceVault } from './vault.ts';

/**
 * Read-only view of a hash-chained Evidence Vault (WORM). Attempts to seal
 * through this port fail; export and audit paths must use this, not the vault.
 */
export type EvidenceVaultReadPort = Readonly<{
  list: () => readonly EvidenceRecord[];
  verifyChain: () => { readonly ok: true; readonly length: number };
}>;

export function createEvidenceVaultReadPort(vault: EvidenceVault): EvidenceVaultReadPort {
  return Object.freeze({
    list: () => vault.list(),
    verifyChain: () => vault.verifyChain(),
  });
}

export function evidenceRecordsDigest(records: readonly EvidenceRecord[]): string {
  return records.map((row) => row.recordSha256).join('|');
}

export function assertEvidenceVaultUnchanged(
  before: readonly EvidenceRecord[],
  after: readonly EvidenceRecord[],
): void {
  if (before.length !== after.length) {
    throw new Error(
      `evidence vault mutation detected: record count ${before.length} -> ${after.length}`,
    );
  }
  const beforeDigest = evidenceRecordsDigest(before);
  const afterDigest = evidenceRecordsDigest(after);
  if (beforeDigest !== afterDigest) {
    throw new Error('evidence vault mutation detected: record hashes differ');
  }
}