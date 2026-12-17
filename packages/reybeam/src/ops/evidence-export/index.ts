import type { ReyBeamEvidenceIndexKeys, ReyBeamWormEvidenceRecord } from './types.ts';
import { extractReyBeamEvidenceIndexKeys } from './index-keys.ts';

function addToMapSet(map: Map<string, Set<string>>, key: string, evidenceId: string): void {
  if (key.length === 0) {
    return;
  }
  let bucket = map.get(key);
  if (!bucket) {
    bucket = new Set();
    map.set(key, bucket);
  }
  bucket.add(evidenceId);
}

export type ReyBeamTransferEvidenceIndex = Readonly<{
  byCustomerId: ReadonlyMap<string, readonly string[]>;
  byTransactionId: ReadonlyMap<string, readonly string[]>;
  byJurisdiction: ReadonlyMap<string, readonly string[]>;
  byPolicyVersion: ReadonlyMap<string, readonly string[]>;
  byEvidenceId: ReadonlyMap<string, ReyBeamEvidenceIndexKeys>;
}>;

function freezeMapSet(map: Map<string, Set<string>>): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  for (const [key, value] of map.entries()) {
    out.set(key, Object.freeze([...value].sort()));
  }
  return out;
}

/**
 * Builds read-only auditor indices from an ordered WORM vault listing.
 */
export function buildReyBeamTransferEvidenceIndex(
  records: readonly ReyBeamWormEvidenceRecord[],
): ReyBeamTransferEvidenceIndex {
  const byCustomerId = new Map<string, Set<string>>();
  const byTransactionId = new Map<string, Set<string>>();
  const byJurisdiction = new Map<string, Set<string>>();
  const byPolicyVersion = new Map<string, Set<string>>();
  const byEvidenceId = new Map<string, ReyBeamEvidenceIndexKeys>();

  for (const record of records) {
    const keys = extractReyBeamEvidenceIndexKeys(record);
    byEvidenceId.set(record.evidenceId, keys);
    for (const customerId of keys.customerIds) {
      addToMapSet(byCustomerId, customerId, record.evidenceId);
    }
    for (const transactionId of keys.transactionIds) {
      addToMapSet(byTransactionId, transactionId, record.evidenceId);
    }
    for (const jurisdiction of keys.jurisdictions) {
      addToMapSet(byJurisdiction, jurisdiction, record.evidenceId);
    }
    for (const policyVersion of keys.policyVersions) {
      addToMapSet(byPolicyVersion, policyVersion, record.evidenceId);
    }
  }

  return Object.freeze({
    byCustomerId: freezeMapSet(byCustomerId),
    byTransactionId: freezeMapSet(byTransactionId),
    byJurisdiction: freezeMapSet(byJurisdiction),
    byPolicyVersion: freezeMapSet(byPolicyVersion),
    byEvidenceId,
  });
}

export function resolveEvidenceIdsByCustomer(
  index: ReyBeamTransferEvidenceIndex,
  customerId: string,
): readonly string[] {
  return index.byCustomerId.get(customerId) ?? Object.freeze([]);
}

export function resolveEvidenceIdsByTransaction(
  index: ReyBeamTransferEvidenceIndex,
  transactionId: string,
): readonly string[] {
  return index.byTransactionId.get(transactionId) ?? Object.freeze([]);
}

export function resolveEvidenceIdsByJurisdiction(
  index: ReyBeamTransferEvidenceIndex,
  jurisdiction: string,
): readonly string[] {
  return index.byJurisdiction.get(jurisdiction) ?? Object.freeze([]);
}

export function resolveEvidenceIdsByPolicyVersion(
  index: ReyBeamTransferEvidenceIndex,
  policyVersion: string,
): readonly string[] {
  return index.byPolicyVersion.get(policyVersion) ?? Object.freeze([]);
}