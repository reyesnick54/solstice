import { commitCanonical } from '@solstice/sunrey-chain';

import { civicDomainDigest } from '../codec/hash.ts';

import { digestTestimonyLogEntry, entryReferencesPartner, type TestimonyLogEntry } from './log-entry.ts';
import {
  type TestimonyHeadSignatureVerifier,
  type TestimonyLogCosignedHead,
  testimonyLogHeadSigningPayload,
  verifyTestimonyLogCosignedHead,
} from './tree-head.ts';
import { TESTIMONY_PARTNER_AUDIT_DOMAIN } from './transparency-log-domains.ts';
import type { TestimonyLogInclusionProof } from './transparency-log.ts';
import { verifyTestimonyLogInclusionProof } from './transparency-log.ts';

export type PartnerAuditExportItem = Readonly<{
  readonly entry: TestimonyLogEntry;
  readonly inclusionProof: TestimonyLogInclusionProof;
}>;

export type PartnerAuditExport = Readonly<{
  readonly partnerId: string;
  readonly exportedAtUtc: string;
  readonly cosignedHead: TestimonyLogCosignedHead;
  readonly items: readonly PartnerAuditExportItem[];
  readonly operatorKeyId: string;
  readonly operatorSignatureHex: string;
}>;

function partnerAuditSigningPayload(exportDoc: Omit<PartnerAuditExport, 'operatorKeyId' | 'operatorSignatureHex'>): string {
  return commitCanonical({
    partnerId: exportDoc.partnerId,
    exportedAtUtc: exportDoc.exportedAtUtc,
    head: exportDoc.cosignedHead.head,
    itemDigests: exportDoc.items.map((item) => item.inclusionProof.leafHash),
    exportDigest: civicDomainDigest(
      TESTIMONY_PARTNER_AUDIT_DOMAIN,
      Buffer.from(
        commitCanonical({
          partnerId: exportDoc.partnerId,
          items: exportDoc.items.map((item) => ({
            entryId: item.entry.entryId,
            kind: item.entry.kind,
            leafHash: item.inclusionProof.leafHash,
          })),
        }),
        'utf8',
      ),
    ),
  });
}

export function buildPartnerAuditExport(input: Readonly<{
  readonly partnerId: string;
  readonly exportedAtUtc: string;
  readonly cosignedHead: TestimonyLogCosignedHead;
  readonly entries: readonly { readonly entry: TestimonyLogEntry; readonly proof: TestimonyLogInclusionProof }[];
}>): Omit<PartnerAuditExport, 'operatorKeyId' | 'operatorSignatureHex'> {
  const items = input.entries
    .filter(({ entry }) => entryReferencesPartner(entry, input.partnerId))
    .map(({ entry, proof }) =>
      Object.freeze({
        entry,
        inclusionProof: proof,
      }),
    );
  for (const other of input.entries) {
    if (
      other.entry.partnerId !== undefined &&
      other.entry.partnerId !== input.partnerId &&
      entryReferencesPartner(other.entry, other.entry.partnerId)
    ) {
      if (items.some((item) => item.entry.entryId === other.entry.entryId)) {
        throw new Error('partner export would leak another partner entry');
      }
    }
  }
  return Object.freeze({
    partnerId: input.partnerId,
    exportedAtUtc: input.exportedAtUtc,
    cosignedHead: input.cosignedHead,
    items: Object.freeze(items),
  });
}

export function signPartnerAuditExport(
  exportWithoutSig: Omit<PartnerAuditExport, 'operatorKeyId' | 'operatorSignatureHex'>,
  operatorKeyId: string,
  sign: (payload: string) => string,
): PartnerAuditExport {
  const payload = partnerAuditSigningPayload(exportWithoutSig);
  return Object.freeze({
    ...exportWithoutSig,
    operatorKeyId,
    operatorSignatureHex: sign(payload),
  });
}

export function verifyPartnerAuditExportOffline(
  doc: PartnerAuditExport,
  verifier: TestimonyHeadSignatureVerifier,
): boolean {
  if (!verifyTestimonyLogCosignedHead(doc.cosignedHead, verifier)) {
    return false;
  }
  const payload = partnerAuditSigningPayload(doc);
  if (!verifier.verify(doc.operatorKeyId, payload, doc.operatorSignatureHex)) {
    return false;
  }
  for (const item of doc.items) {
    if (item.entry.partnerId !== undefined && item.entry.partnerId !== doc.partnerId) {
      return false;
    }
    if (digestTestimonyLogEntry(item.entry) !== item.inclusionProof.leafHash) {
      return false;
    }
    if (
      !verifyTestimonyLogInclusionProof({
        leafIndex: item.inclusionProof.leafIndex,
        treeSize: item.inclusionProof.treeSize,
        leafHash: item.inclusionProof.leafHash,
        rootHash: doc.cosignedHead.head.rootHash,
        inclusionPath: item.inclusionProof.inclusionPath,
      })
    ) {
      return false;
    }
    if (item.inclusionProof.treeSize !== doc.cosignedHead.head.treeSize) {
      return false;
    }
  }
  return true;
}