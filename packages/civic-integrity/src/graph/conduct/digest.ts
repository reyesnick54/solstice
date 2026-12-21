import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../../codec/hash.ts';
import type { CegConcernsEdge, CegEvidencesEdge } from '../edges.ts';
import type { CegEventNode } from '../nodes.ts';

function encodeSpanRefs(spans: readonly { readonly offset: bigint; readonly length: bigint }[]): Buffer {
  const parts = spans.map((span) => Buffer.concat([encodeU64(span.offset), encodeU64(span.length)]));
  return Buffer.concat(parts);
}

export function conductEventDigest(node: CegEventNode): string {
  const payload = Buffer.concat([
    encodeString(node.nodeId),
    encodeString(node.eventKindCatalogueVersion),
    encodeString(node.eventKind),
    encodeString(node.eventRef),
    encodeString(node.subjectNodeId),
    encodeString(node.eventTime),
    encodeString(node.snapshotDigest),
    encodeSpanRefs(node.byteSpanRefs),
    encodeU64(node.version),
    encodeString(node.validTime),
    encodeString(node.knowableAt),
    encodeString(node.recordedAt),
  ]);
  return civicDomainDigest('sunrey/civic/conduct_event/v1', payload);
}

export function conductLinkDigest(edge: CegEvidencesEdge | CegConcernsEdge): string {
  const payload = Buffer.concat([
    encodeString(edge.edgeId),
    encodeString(edge.kind),
    encodeString(edge.fromNodeId),
    encodeString(edge.toNodeId),
    encodeString(edge.curatorId),
    encodeString(edge.justification.snapshotDigest),
    encodeSpanRefs(edge.justification.byteSpanRefs),
    encodeU64(edge.version),
    encodeString(edge.validTime),
    encodeString(edge.knowableAt),
    encodeString(edge.recordedAt),
  ]);
  return civicDomainDigest('sunrey/civic/conduct_link/v1', payload);
}