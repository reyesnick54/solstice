import type {
  ProofCarryingFinancialEvent,
  ReyBeamTransferEvidenceAnchor,
  ReyBeamWormEvidenceRecord,
} from './types.ts';
import type { ReyBeamTransferEvidenceIndex } from './index.ts';
import { extractReyBeamEvidenceIndexKeys } from './index-keys.ts';
import {
  kernelStatusFromRecord,
  permissionNarrativeForRecord,
  policyVersionFromRecord,
  jurisdictionFromRecord,
  settlementPostedFromRecord,
} from './narrative.ts';

function recordById(records: readonly ReyBeamWormEvidenceRecord[]): Map<string, ReyBeamWormEvidenceRecord> {
  const map = new Map<string, ReyBeamWormEvidenceRecord>();
  for (const record of records) {
    map.set(record.evidenceId, record);
  }
  return map;
}

function anchorMatchesKeys(
  anchor: ReyBeamTransferEvidenceAnchor,
  keys: ReturnType<typeof extractReyBeamEvidenceIndexKeys>,
): boolean {
  const customerOk =
    keys.customerIds.length === 0 || keys.customerIds.includes(anchor.customerId);
  const jurisdictionOk =
    keys.jurisdictions.length === 0 || keys.jurisdictions.includes(anchor.jurisdiction);
  const policyOk =
    keys.policyVersions.length === 0 || keys.policyVersions.includes(anchor.policyVersion);
  const objectKeyOk =
    anchor.objectKey === undefined ||
    keys.objectKeys.length === 0 ||
    keys.objectKeys.includes(anchor.objectKey);
  const objectIdOk =
    anchor.objectId === undefined ||
    keys.objectIds.length === 0 ||
    keys.objectIds.includes(anchor.objectId);
  return customerOk && jurisdictionOk && policyOk && objectKeyOk && objectIdOk;
}

function seedEvidenceIds(
  index: ReyBeamTransferEvidenceIndex,
  anchor: ReyBeamTransferEvidenceAnchor,
): Set<string> {
  const seeds = new Set<string>();
  for (const evidenceId of index.byTransactionId.get(anchor.transactionId) ?? []) {
    seeds.add(evidenceId);
  }
  for (const keys of index.byEvidenceId.values()) {
    const objectKeyMatch =
      anchor.objectKey !== undefined && keys.objectKeys.includes(anchor.objectKey);
    const objectIdMatch =
      anchor.objectId !== undefined && keys.objectIds.includes(anchor.objectId);
    if (objectKeyMatch || objectIdMatch) {
      seeds.add(keys.evidenceId);
    }
  }
  return seeds;
}

function expandLinkedEvidence(
  seeds: Set<string>,
  recordsById: Map<string, ReyBeamWormEvidenceRecord>,
): Set<string> {
  const expanded = new Set(seeds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const evidenceId of [...expanded]) {
      const record = recordsById.get(evidenceId);
      if (!record) {
        continue;
      }
      const keys = extractReyBeamEvidenceIndexKeys(record);
      for (const refId of keys.referencedEvidenceIds) {
        if (!expanded.has(refId)) {
          expanded.add(refId);
          changed = true;
        }
      }
      for (const txId of keys.transactionIds) {
        for (const recordRow of recordsById.values()) {
          const rowKeys = extractReyBeamEvidenceIndexKeys(recordRow);
          if (rowKeys.transactionIds.includes(txId) && !expanded.has(recordRow.evidenceId)) {
            expanded.add(recordRow.evidenceId);
            changed = true;
          }
        }
      }
    }
  }
  return expanded;
}

function toPcfe(record: ReyBeamWormEvidenceRecord): ProofCarryingFinancialEvent {
  return Object.freeze({
    seq: record.seq,
    evidenceId: record.evidenceId,
    kind: record.kind,
    sealedAt: record.sealedAt,
    recordSha256: record.recordSha256,
    settlementPosted: settlementPostedFromRecord(record),
    kernelStatus: kernelStatusFromRecord(record),
    policyVersion: policyVersionFromRecord(record),
    jurisdiction: jurisdictionFromRecord(record),
    permissionNarrative: permissionNarrativeForRecord(record),
    payload: record.payload,
  });
}

/**
 * Reconstructs the Proof-Carrying Financial Event chain for one transfer anchor.
 */
export function reconstructTransferPcfeChain(input: {
  readonly anchor: ReyBeamTransferEvidenceAnchor;
  readonly records: readonly ReyBeamWormEvidenceRecord[];
  readonly index: ReyBeamTransferEvidenceIndex;
}): readonly ProofCarryingFinancialEvent[] {
  const recordsById = recordById(input.records);
  const seeds = seedEvidenceIds(input.index, input.anchor);
  if (seeds.size === 0) {
    return Object.freeze([]);
  }
  const linked = expandLinkedEvidence(seeds, recordsById);
  const selected: ReyBeamWormEvidenceRecord[] = [];
  for (const evidenceId of linked) {
    const record = recordsById.get(evidenceId);
    if (!record) {
      continue;
    }
    const keys = input.index.byEvidenceId.get(evidenceId) ?? extractReyBeamEvidenceIndexKeys(record);
    const transactionBound = keys.transactionIds.includes(input.anchor.transactionId);
    if (!transactionBound && !seeds.has(evidenceId)) {
      continue;
    }
    if (!anchorMatchesKeys(input.anchor, keys)) {
      continue;
    }
    selected.push(record);
  }
  selected.sort((left, right) => {
    const leftSeq = BigInt(left.seq);
    const rightSeq = BigInt(right.seq);
    if (leftSeq < rightSeq) {
      return -1;
    }
    if (leftSeq > rightSeq) {
      return 1;
    }
    return 0;
  });
  return Object.freeze(selected.map(toPcfe));
}