import { createHash } from 'node:crypto';

import { civicRecordDigest } from '../codec/hash.ts';
import { compareCodeUnits } from '../verification/fixed.ts';
import { stableAssuranceJson } from './canonical-json.ts';

export const REANCHOR_RECORD_SCHEMA = 'skyrey.assurance.reanchor_record.v1' as const;

export type CivicEvidenceAnchorPayloadV1 = Readonly<{
  readonly vaultRecordHash: string;
  readonly schemaId: string;
  readonly purpose: string;
}>;

export type CivicAnchorIndexEntryV1 = Readonly<{
  readonly purpose: string;
  readonly root: string;
  readonly payload: CivicEvidenceAnchorPayloadV1;
  readonly txId: string;
  readonly networkProfile: 'simulation' | 'testnet' | 'mainnet';
}>;

export type ReanchorRecordV1 = Readonly<{
  readonly schemaVersion: typeof REANCHOR_RECORD_SCHEMA;
  readonly originalPurpose: string;
  readonly root: string;
  readonly missingTxId: string;
  readonly newTxId: string;
  readonly reason: string;
  readonly at: string;
}>;

export type CivicReanchorOutcomeV1 = Readonly<{
  readonly records: readonly ReanchorRecordV1[];
  readonly refusedRootMismatch: readonly Readonly<{ readonly purpose: string; readonly root: string; readonly recomputedRoot: string }>[];
}>;

export const SKYREY_MAINNET_REANCHOR_REFUSAL =
  'SkyRey EvidenceAnchor reanchoring is refused against mainnet in this repository state' as const;

function deterministicTxId(purpose: string, root: string, nonce: string): string {
  return createHash('sha256')
    .update(`cip.reanchor.tx:${purpose}:${root}:${nonce}`, 'utf8')
    .digest('hex');
}

export function recomputeAnchorRoot(payload: CivicEvidenceAnchorPayloadV1): string {
  return payload.vaultRecordHash;
}

export class SimulationCivicAnchorChain {
  private readonly payloadsByTx = new Map<string, CivicEvidenceAnchorPayloadV1>();
  private readonly txByPurpose = new Map<string, string>();

  register(entry: CivicAnchorIndexEntryV1): void {
    if (recomputeAnchorRoot(entry.payload) !== entry.root) {
      throw new Error(`anchor root incident for ${entry.purpose}`);
    }
    this.payloadsByTx.set(entry.txId, entry.payload);
    this.txByPurpose.set(entry.purpose, entry.txId);
  }

  hasTx(txId: string): boolean {
    return this.payloadsByTx.has(txId);
  }

  purposeTxId(purpose: string): string | undefined {
    return this.txByPurpose.get(purpose);
  }

  drop(txId: string): boolean {
    const payload = this.payloadsByTx.get(txId);
    if (!payload) {
      return false;
    }
    this.payloadsByTx.delete(txId);
    for (const [purpose, id] of this.txByPurpose) {
      if (id === txId) {
        this.txByPurpose.delete(purpose);
      }
    }
    void payload;
    return true;
  }

  resubmit(payload: CivicEvidenceAnchorPayloadV1, nonce: string): string {
    const txId = deterministicTxId(payload.purpose, payload.vaultRecordHash, nonce);
    this.payloadsByTx.set(txId, payload);
    this.txByPurpose.set(payload.purpose, txId);
    return txId;
  }
}

export function reanchorMissingCivicAnchors(input: {
  readonly entries: readonly CivicAnchorIndexEntryV1[];
  readonly chain: SimulationCivicAnchorChain;
  readonly existingRecords?: readonly ReanchorRecordV1[];
  readonly atUtc: string;
  readonly reason: string;
  readonly nonceSeed?: string;
}): CivicReanchorOutcomeV1 {
  if (input.entries.some((row) => row.networkProfile === 'mainnet')) {
    throw new Error(SKYREY_MAINNET_REANCHOR_REFUSAL);
  }

  const refusedRootMismatch: { purpose: string; root: string; recomputedRoot: string }[] = [];
  for (const entry of input.entries) {
    const recomputed = recomputeAnchorRoot(entry.payload);
    if (recomputed !== entry.root) {
      refusedRootMismatch.push({ purpose: entry.purpose, root: entry.root, recomputedRoot: recomputed });
    }
  }
  if (refusedRootMismatch.length > 0) {
    return Object.freeze({ records: Object.freeze([]), refusedRootMismatch: Object.freeze(refusedRootMismatch) });
  }

  const priorByPurpose = new Map<string, ReanchorRecordV1>();
  for (const row of input.existingRecords ?? []) {
    priorByPurpose.set(row.originalPurpose, row);
  }

  const records: ReanchorRecordV1[] = [];
  const nonceSeed = input.nonceSeed ?? 'reanchor-simulation-v1';

  for (const entry of [...input.entries].sort((left, right) => compareCodeUnits(left.purpose, right.purpose))) {
    if (input.chain.hasTx(entry.txId)) {
      input.chain.register(entry);
      continue;
    }
    const prior = priorByPurpose.get(entry.purpose);
    if (prior && input.chain.hasTx(prior.newTxId)) {
      continue;
    }
    const newTxId = input.chain.resubmit(entry.payload, `${nonceSeed}:${entry.purpose}`);
    const record = Object.freeze({
      schemaVersion: REANCHOR_RECORD_SCHEMA,
      originalPurpose: entry.purpose,
      root: entry.root,
      missingTxId: entry.txId,
      newTxId,
      reason: input.reason,
      at: input.atUtc,
    });
    const digest = civicRecordDigest('sunrey/civic/reanchor_record/v1', JSON.parse(stableAssuranceJson(record)));
    if (digest.length !== 64) {
      throw new Error('reanchor record digest invalid');
    }
    records.push(record);
    priorByPurpose.set(entry.purpose, record);
  }

  return Object.freeze({
    records: Object.freeze(records),
    refusedRootMismatch: Object.freeze([]),
  });
}