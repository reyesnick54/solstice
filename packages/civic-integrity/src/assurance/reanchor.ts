/**
 * P11.5 — re-submit identical EvidenceAnchor payloads when chain txs are missing.
 * Simulation/testnet only; root mismatch is an incident, not a reanchor.
 */

import { civicRecordDigest } from '../codec/hash.ts';
import type { SkyreyTradingProfile } from '../policy/facts.ts';

export const REANCHOR_RECORD_SCHEMA = 'cip.assurance.reanchor_record.v1' as const;

export type ReanchorRecordV1 = Readonly<{
  readonly schemaVersion: typeof REANCHOR_RECORD_SCHEMA;
  readonly originalPurpose: string;
  readonly root: string;
  readonly missingTxId: string;
  readonly newTxId: string;
  readonly reason: string;
  readonly at: string;
}>;

export type CivicChainEvidenceAnchorTx = Readonly<{
  readonly txId: string;
  readonly purpose: string;
  /** Public Merkle or epoch root carried on chain (hashes only). */
  readonly root: string;
  readonly vaultRecordHash: string;
  readonly schemaId: string;
  /** Hex-encoded canonical anchor body bytes for idempotent re-submission. */
  readonly payloadBytesHex: string;
}>;

export type ReanchorPlanOutcome =
  | Readonly<{ readonly outcome: 'SUBMIT'; readonly record: ReanchorRecordV1 }>
  | Readonly<{
      readonly outcome: 'REFUSE';
      readonly code: 'MAINNET_FORBIDDEN' | 'ROOT_MISMATCH' | 'IDEMPOTENT_ALREADY_RECORDED';
      readonly reason: string;
    }>;

export function reanchorRecordDigest(record: ReanchorRecordV1): string {
  return civicRecordDigest('sunrey/civic/reanchor_record/v1', record);
}

export function findMissingEvidenceAnchorTransactions(input: Readonly<{
  readonly indexedTxIds: ReadonlySet<string>;
  readonly requiredAnchors: readonly CivicChainEvidenceAnchorTx[];
}>): readonly CivicChainEvidenceAnchorTx[] {
  return Object.freeze(
    input.requiredAnchors.filter((row) => !input.indexedTxIds.has(row.txId)),
  );
}

function idempotentReanchorExists(
  prior: readonly ReanchorRecordV1[],
  missing: CivicChainEvidenceAnchorTx,
  newTxId: string,
): boolean {
  return prior.some(
    (row) =>
      row.missingTxId === missing.txId ||
      (row.originalPurpose === missing.purpose && row.root === missing.root && row.newTxId === newTxId),
  );
}

/**
 * Plans a single reanchor. Refuses mainnet (`live`), refuses when an anchored root disagrees with
 * the durable record (incident), and is idempotent when the same reanchor was already recorded.
 */
export function planEvidenceAnchorReanchor(input: Readonly<{
  readonly networkState: SkyreyTradingProfile;
  readonly missing: CivicChainEvidenceAnchorTx;
  readonly newTxId: string;
  readonly reason: string;
  readonly at: string;
  readonly anchoredRootByPurpose: ReadonlyMap<string, string>;
  readonly priorReanchors?: readonly ReanchorRecordV1[];
}>): ReanchorPlanOutcome {
  if (input.networkState === 'live') {
    return Object.freeze({
      outcome: 'REFUSE',
      code: 'MAINNET_FORBIDDEN',
      reason: 'EvidenceAnchor reanchor is forbidden on mainnet; open an incident instead',
    });
  }
  const anchored = input.anchoredRootByPurpose.get(input.missing.purpose);
  if (anchored !== undefined && anchored !== input.missing.root) {
    return Object.freeze({
      outcome: 'REFUSE',
      code: 'ROOT_MISMATCH',
      reason: `anchored root for ${input.missing.purpose} differs from durable record — incident, not reanchor`,
    });
  }
  const prior = input.priorReanchors ?? [];
  if (idempotentReanchorExists(prior, input.missing, input.newTxId)) {
    return Object.freeze({
      outcome: 'REFUSE',
      code: 'IDEMPOTENT_ALREADY_RECORDED',
      reason: 'reanchor for this missing transaction was already recorded',
    });
  }
  const record: ReanchorRecordV1 = Object.freeze({
    schemaVersion: REANCHOR_RECORD_SCHEMA,
    originalPurpose: input.missing.purpose,
    root: input.missing.root,
    missingTxId: input.missing.txId,
    newTxId: input.newTxId,
    reason: input.reason,
    at: input.at,
  });
  return Object.freeze({ outcome: 'SUBMIT', record });
}

/** Idempotent batch planner (order-stable). */
export function planEvidenceAnchorReanchors(input: Readonly<{
  readonly networkState: SkyreyTradingProfile;
  readonly indexedTxIds: ReadonlySet<string>;
  readonly requiredAnchors: readonly CivicChainEvidenceAnchorTx[];
  readonly newTxIdForMissing: (missing: CivicChainEvidenceAnchorTx) => string;
  readonly reason: string;
  readonly at: string;
  readonly anchoredRootByPurpose: ReadonlyMap<string, string>;
  readonly priorReanchors?: readonly ReanchorRecordV1[];
}>): Readonly<{
  readonly missing: readonly CivicChainEvidenceAnchorTx[];
  readonly plans: readonly ReanchorPlanOutcome[];
  readonly records: readonly ReanchorRecordV1[];
}> {
  const missing = findMissingEvidenceAnchorTransactions({
    indexedTxIds: input.indexedTxIds,
    requiredAnchors: input.requiredAnchors,
  });
  const plans: ReanchorPlanOutcome[] = [];
  const records: ReanchorRecordV1[] = [];
  const rolling = [...(input.priorReanchors ?? [])];
  for (const row of missing) {
    const plan = planEvidenceAnchorReanchor({
      networkState: input.networkState,
      missing: row,
      newTxId: input.newTxIdForMissing(row),
      reason: input.reason,
      at: input.at,
      anchoredRootByPurpose: input.anchoredRootByPurpose,
      priorReanchors: rolling,
    });
    plans.push(plan);
    if (plan.outcome === 'SUBMIT') {
      records.push(plan.record);
      rolling.push(plan.record);
    }
  }
  return Object.freeze({ missing, plans: Object.freeze(plans), records: Object.freeze(records) });
}