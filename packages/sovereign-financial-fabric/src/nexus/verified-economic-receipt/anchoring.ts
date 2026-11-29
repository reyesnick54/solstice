import { objectCommitmentId, protocolRecordToCanonical } from '@solstice/sff-shared-foundations';

import { VER_BINDING_DOMAIN } from './constants.ts';

import type { VerifiedEconomicReceipt } from './types.ts';

export type VerChainAnchorRecord = {
  readonly anchorId: string;
  readonly receiptId: string;
  readonly evidenceCommitment: string;
  readonly correlationGraphCommitment: string;
  readonly sealedAt: string;
  readonly chainAvailable: boolean;
  readonly anchorRoot: string;
};

/** Anchors commitments only — no raw receipt, identity, amount, or commercial terms on chain. */
export function buildVerAnchorRecord(
  receipt: VerifiedEconomicReceipt,
  sealedAt: string,
  chainAvailable: boolean,
): VerChainAnchorRecord {
  const canonical = protocolRecordToCanonical({
    domain: 'sunrey.nexus.ver.anchor.v1',
    receiptId: receipt.receiptId,
    evidenceCommitment: receipt.evidenceCommitment,
    correlationGraphCommitment: receipt.correlationGraphCommitment,
    commercialTermsHidingCommitment: receipt.commercialTermsHidingCommitment,
    amountHidingCommitment: receipt.amountHidingCommitment,
    sealedAt,
    chainAvailable,
  });
  const anchorRoot = objectCommitmentId(VER_BINDING_DOMAIN, { kind: 'CHAIN_ANCHOR_ROOT', canonical });
  return Object.freeze({
    anchorId: objectCommitmentId(VER_BINDING_DOMAIN, { kind: 'CHAIN_ANCHOR_ID', anchorRoot }),
    receiptId: receipt.receiptId,
    evidenceCommitment: receipt.evidenceCommitment,
    correlationGraphCommitment: receipt.correlationGraphCommitment,
    sealedAt,
    chainAvailable,
    anchorRoot,
  });
}

export function attachVerChainAnchor(
  receipt: VerifiedEconomicReceipt,
  sealedAt: string,
  chainAvailable: boolean,
): VerifiedEconomicReceipt {
  const anchor = buildVerAnchorRecord(receipt, sealedAt, chainAvailable);
  return Object.freeze({ ...receipt, chainAnchorRef: anchor.anchorId });
}

export function verifyVerAnchorRecord(record: VerChainAnchorRecord, receipt: VerifiedEconomicReceipt): boolean {
  const rebuilt = buildVerAnchorRecord(receipt, record.sealedAt, record.chainAvailable);
  return rebuilt.anchorRoot === record.anchorRoot;
}