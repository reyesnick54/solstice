import type { UtcInstant } from '@solstice/domain';
import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import type { CegEdge, CegEdgeStore } from '../graph/edges.ts';
import type { CegNode, CegNodeStore } from '../graph/nodes.ts';
import { compareUtcInstant, type CegBitemporalTimes } from '../graph/time.ts';
import { hashSortedHexList } from './merkle.ts';

export type CivicEvidenceGraphState = Readonly<{
  nodes: CegNodeStore;
  edges: CegEdgeStore;
  translationLinks: readonly CivicTranslationLink[];
}>;

export type CivicTranslationLink = Readonly<{
  readonly linkId: string;
  readonly sourceSnapshotDigest: string;
  readonly targetSnapshotDigest: string;
  readonly languageFrom: string;
  readonly languageTo: string;
  readonly recordedAt: UtcInstant;
  readonly knowableAt: UtcInstant;
}>;

function visibleAt(times: CegBitemporalTimes, asOf: UtcInstant): boolean {
  return compareUtcInstant(times.knowableAt, asOf) <= 0 && compareUtcInstant(times.recordedAt, asOf) <= 0;
}

function cegNodeDigest(node: CegNode): string {
  return civicRecordDigest('sunrey/civic/ceg_node/v1', node as unknown as Record<string, unknown>);
}

function cegEdgeDigest(edge: CegEdge): string {
  return civicRecordDigest('sunrey/civic/ceg_edge/v1', edge as unknown as Record<string, unknown>);
}

function translationDigest(link: CivicTranslationLink): string {
  const payload = Buffer.concat([
    encodeString(link.linkId),
    encodeString(link.sourceSnapshotDigest),
    encodeString(link.targetSnapshotDigest),
    encodeString(link.languageFrom),
    encodeString(link.languageTo),
    encodeString(link.recordedAt),
    encodeString(link.knowableAt),
  ]);
  return civicDomainDigest('sunrey/civic/translation_link/v1', payload);
}

/**
 * Algorithm A1 — graph root as known at `asOf` (knowable and recorded timestamps).
 */
export function cegGraphDigestAsKnown(state: CivicEvidenceGraphState, asOf: UtcInstant): string {
  const nodeDigests: string[] = [];
  for (const node of state.nodes.nodes.values()) {
    if (visibleAt(node, asOf)) {
      nodeDigests.push(cegNodeDigest(node));
    }
  }
  const edgeDigests: string[] = [];
  for (const edge of state.edges.edges.values()) {
    if (visibleAt(edge, asOf)) {
      edgeDigests.push(cegEdgeDigest(edge));
    }
  }
  const translationDigests: string[] = [];
  for (const link of state.translationLinks) {
    if (
      compareUtcInstant(link.knowableAt, asOf) <= 0 &&
      compareUtcInstant(link.recordedAt, asOf) <= 0
    ) {
      translationDigests.push(translationDigest(link));
    }
  }
  const payload = Buffer.concat([
    encodeString(hashSortedHexList(nodeDigests)),
    encodeString(hashSortedHexList(edgeDigests)),
    encodeString(hashSortedHexList(translationDigests)),
    encodeU64(BigInt(nodeDigests.length)),
    encodeU64(BigInt(edgeDigests.length)),
    encodeU64(BigInt(translationDigests.length)),
    encodeString(asOf),
  ]);
  return civicDomainDigest('sunrey/civic/ceg_graph_root/v1', payload);
}