import { buildReyBeamTransferEvidenceIndex } from './index.ts';
import { reconstructTransferPcfeChain } from './reconstruct.ts';
import { assertReyBeamEvidenceVaultUnchanged, bindReyBeamEvidenceVaultReadPort } from './read-only.ts';
import type {
  ReyBeamAuditorEvidenceExport,
  ReyBeamEvidenceVaultReadPort,
  ReyBeamTransferEvidenceAnchor,
} from './types.ts';
import { REYBEAM_AUDITOR_EVIDENCE_EXPORT_FORMAT_VERSION } from './types.ts';

export const asReyBeamEvidenceVaultReadPort = bindReyBeamEvidenceVaultReadPort;

function exportSettlementPosted(chain: readonly { readonly settlementPosted: boolean }[]): boolean {
  return chain.some((row) => row.settlementPosted);
}

/**
 * Strictly read-only regulator / auditor export. Does not call seal or mutate vault state.
 */
export function exportTransferEvidenceForAuditor(input: {
  readonly anchor: ReyBeamTransferEvidenceAnchor;
  readonly vault: ReyBeamEvidenceVaultReadPort;
}): ReyBeamAuditorEvidenceExport {
  const before = input.vault.list();
  const verified = input.vault.verifyChain();
  const index = buildReyBeamTransferEvidenceIndex(before);
  const pcfeChain = reconstructTransferPcfeChain({
    anchor: input.anchor,
    records: before,
    index,
  });
  const indexedIds = Object.freeze(
    pcfeChain.map((row) => row.evidenceId).sort(),
  );
  const after = input.vault.list();
  assertReyBeamEvidenceVaultUnchanged(before, after);

  return Object.freeze({
    formatVersion: REYBEAM_AUDITOR_EVIDENCE_EXPORT_FORMAT_VERSION,
    anchor: input.anchor,
    chainVerified: verified.ok === true && verified.length === before.length,
    settlementPosted: exportSettlementPosted(pcfeChain),
    pcfeChain,
    indexedEvidenceIds: indexedIds,
  });
}