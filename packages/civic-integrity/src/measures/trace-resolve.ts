import type { UtcInstant } from '@solstice/domain';

import { asKnown } from '../graph/conduct/projection.ts';
import type { CegEdgeStore } from '../graph/edges.ts';
import type { CegCommitmentNode, CegNodeStore } from '../graph/nodes.ts';
import type { SourceAdmissionRecord, SnapshotRecord } from './types.ts';

export function resolveCommitmentNode(
  store: CegNodeStore,
  edges: CegEdgeStore,
  commitmentNodeId: string,
  asOf: UtcInstant,
): { readonly ok: true; readonly node: CegCommitmentNode } | { readonly ok: false } {
  const projected = asKnown({ nodes: store, edges }, asOf);
  const node = projected.nodes.nodes.get(commitmentNodeId);
  if (!node || node.kind !== 'COMMITMENT') {
    return { ok: false };
  }
  return { ok: true, node };
}

export function resolveAdmission(
  admissions: readonly SourceAdmissionRecord[],
  sourceId: string,
): SourceAdmissionRecord | null {
  return admissions.find((row) => row.sourceId === sourceId) ?? null;
}

export function resolveSnapshot(
  snapshots: readonly SnapshotRecord[],
  snapshotId: string,
): SnapshotRecord | null {
  return snapshots.find((row) => row.snapshotId === snapshotId) ?? null;
}