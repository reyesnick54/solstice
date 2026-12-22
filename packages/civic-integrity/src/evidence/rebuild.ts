import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import { EvidenceVault, type EvidenceRecord } from '@solstice/evidence';
import { FrozenClock } from '@solstice/config';

import { digestCivicEvidence } from '../codec/records.ts';
import { evidenceBatchLeafDigest, sourceVersionHeadDigest } from '../codec/hash.ts';
import { createCegEdgeStore, type CegEdge } from '../graph/edges.ts';
import {
  createCegNodeStore,
  type CegNode,
} from '../graph/nodes.ts';
import type { CivicAnchoredEvidenceBatch } from './anchor.ts';
import { CIVIC_EVIDENCE_ANCHOR_SCHEMA } from './anchor.ts';
import {
  cegGraphDigestAsKnown,
  type CivicEvidenceGraphState,
  type CivicTranslationLink,
} from './digest.ts';
import { civicEvidenceBatchRoot, stableLeafOrder } from './merkle.ts';
import { registerTranslationLink } from './translate.ts';
import { createInMemorySnapshotStore, type SnapshotStore } from './snapshot.ts';

const GENESIS_HEAD = '0'.repeat(64);

export type CivicEvidenceRebuildInput = Readonly<{
  snapshotStore: SnapshotStore;
  anchoredBatches: readonly CivicAnchoredEvidenceBatch[];
  vaultRecords: readonly EvidenceRecord[];
}>;

/**
 * Algorithm A2 — rebuild graph and batch roots from durable snapshot store,
 * anchored batches, and Evidence Vault replay. No mutable local pipeline state.
 */
export function rebuildCivicEvidenceFromAnchors(input: CivicEvidenceRebuildInput): {
  readonly graph: CivicEvidenceGraphState;
  readonly batchRoots: ReadonlyMap<string, string>;
} {
  const vault = new EvidenceVault(new FrozenClock(asUtcInstant('2026-01-01T00:00:00.000Z')));
  vault.hydrateFromPersisted(input.vaultRecords);

  const nodes: CegNode[] = [];
  const edges: CegEdge[] = [];
  const translationLinks: CivicTranslationLink[] = [];
  const versionHeads = new Map<string, string>();
  const sequenceBySource = new Map<string, bigint>();

  for (const record of vault.list()) {
    switch (record.kind) {
      case 'cip.evidence.snapshot_recorded.v1': {
        const payload = record.payload as {
          snapshotDigest: string;
          sourceId: string;
          fetchedAtUtc: string;
          quarantined?: boolean;
        };
        if (payload.quarantined) {
          break;
        }
        if (!input.snapshotStore.get(payload.snapshotDigest)) {
          throw new Error(`missing snapshot bytes for ${payload.snapshotDigest}`);
        }
        break;
      }
      case 'cip.source.revision_detected.v1':
        break;
      case 'cip.translation.link.v1':
        translationLinks.push(record.payload as CivicTranslationLink);
        break;
      case 'cip.commitment.registered.v1':
        break;
      default:
        break;
    }
  }

  for (const record of vault.list()) {
    if (record.kind === 'cip.ceg.materialized_node.v1') {
      nodes.push(record.payload as CegNode);
    }
    if (record.kind === 'cip.ceg.materialized_edge.v1') {
      edges.push(record.payload as CegEdge);
    }
  }

  for (const record of vault.list()) {
    if (record.kind !== 'cip.evidence.snapshot_recorded.v1') {
      continue;
    }
    const payload = record.payload as {
      snapshotId: string;
      sourceId: string;
      snapshotDigest: string;
      fetchedAtUtc: string;
      quarantined?: boolean;
    };
    if (payload.quarantined) {
      continue;
    }
    const seq = (sequenceBySource.get(payload.sourceId) ?? 0n) + 1n;
    sequenceBySource.set(payload.sourceId, seq);
    const prev = versionHeads.get(payload.sourceId) ?? GENESIS_HEAD;
    versionHeads.set(
      payload.sourceId,
      sourceVersionHeadDigest({
        prevHeadDigest: prev,
        sourceId: payload.sourceId,
        sequence: seq,
        snapshotDigest: payload.snapshotDigest,
        fetchedAtUtc: payload.fetchedAtUtc,
        fetcherId: 'rebuild',
      }),
    );
  }

  const evidenceDigests: string[] = [];
  for (const node of nodes) {
    if (node.kind !== 'EVIDENCE') {
      continue;
    }
    evidenceDigests.push(
      digestCivicEvidence({
        schemaVersion: 'cip.evidence.v1',
        evidenceId: node.nodeId,
        sourceId: node.sourceId,
        snapshotDigest: node.snapshotDigest,
        recordedAtUtc: node.recordedAt as string,
      }),
    );
  }

  // Observer attestations and corroboration results are batch leaves too (F4).
  for (const record of vault.list()) {
    if (record.kind === 'cip.source.observer_attestation.v1') {
      evidenceDigests.push((record.payload as { attestationDigest: string }).attestationDigest);
    } else if (record.kind === 'cip.source.observer_corroboration.v1') {
      evidenceDigests.push((record.payload as { resultDigest: string }).resultDigest);
    }
  }

  const batchRoots = new Map<string, string>();
  for (const anchored of input.anchoredBatches) {
    const batchId = anchored.batchId;
    const orderedLeaves = stableLeafOrder(
      evidenceDigests.map((digest, index) => ({ digest, index: BigInt(index) })),
      (entry) => entry.digest,
    ).map((entry, leafIndex) =>
      evidenceBatchLeafDigest({
        batchId,
        leafIndex: BigInt(leafIndex),
        evidenceDigest: entry.digest,
      }),
    );
  const root = civicEvidenceBatchRoot(orderedLeaves);
    if (root !== anchored.batchRoot) {
      throw new Error(`batch root mismatch for ${batchId}`);
    }
    batchRoots.set(batchId, root);
    const vaultAnchor = vault.list().find(
      (row) => row.kind === CIVIC_EVIDENCE_ANCHOR_SCHEMA && (row.payload as { batchId: string }).batchId === batchId,
    );
    if (!vaultAnchor || vaultAnchor.recordSha256 !== anchored.vaultRecordHash) {
      throw new Error(`vault anchor hash mismatch for ${batchId}`);
    }
  }

  const graph = Object.freeze({
    nodes: createCegNodeStore(nodes),
    edges: createCegEdgeStore(edges),
    translationLinks: Object.freeze([...translationLinks]),
  });

  return Object.freeze({ graph, batchRoots });
}

export function graphDigestsAtTimes(
  graph: CivicEvidenceGraphState,
  times: readonly UtcInstant[],
): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (const t of times) {
    out.set(t as string, cegGraphDigestAsKnown(graph, t));
  }
  return out;
}