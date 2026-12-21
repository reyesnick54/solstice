import { asCegVersion, type CegBitemporalTimes } from './time.ts';
import type { CegEdge } from './edges.ts';
import type { CegNode } from './nodes.ts';
import { canonicalizeCegUtcInstant, requireCanonicalCegUtcInstant } from './canonical-instant.ts';

function sortKeys(value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  const obj = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    out[key] = sortKeys(obj[key]);
  }
  return out;
}

export function cegEntityCanonicalJson(value: CegNode | CegEdge): string {
  return JSON.stringify(sortKeys(value));
}

function reviveBigIntFields(record: Record<string, unknown>): void {
  if (typeof record.version === 'string') {
    record.version = asCegVersion(BigInt(record.version));
  }
  const spans = record.byteSpanRefs;
  if (Array.isArray(spans)) {
    for (const span of spans) {
      if (span && typeof span === 'object') {
        const s = span as Record<string, unknown>;
        if (typeof s.offset === 'string') {
          s.offset = BigInt(s.offset);
        }
        if (typeof s.length === 'string') {
          s.length = BigInt(s.length);
        }
      }
    }
  }
}

function reviveTimes(record: Record<string, unknown>): CegBitemporalTimes {
  const validTime = requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(String(record.validTime)));
  const knowableAt = requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(String(record.knowableAt)));
  const recordedAt = requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(String(record.recordedAt)));
  return Object.freeze({ validTime, knowableAt, recordedAt });
}

export function parseCegNodeCanonical(body: string): CegNode {
  const parsed = JSON.parse(body) as Record<string, unknown>;
  reviveBigIntFields(parsed);
  const times = reviveTimes(parsed);
  return Object.freeze({ ...parsed, ...times }) as CegNode;
}

export function parseCegEdgeCanonical(body: string): CegEdge {
  const parsed = JSON.parse(body) as Record<string, unknown>;
  reviveBigIntFields(parsed);
  const times = reviveTimes(parsed);
  return Object.freeze({ ...parsed, ...times }) as CegEdge;
}

export function normalizeCegNodeTimes(node: CegNode): CegNode {
  return Object.freeze({
    ...node,
    validTime: requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(node.validTime)),
    knowableAt: requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(node.knowableAt)),
    recordedAt: requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(node.recordedAt)),
  });
}

export function normalizeCegEdgeTimes(edge: CegEdge): CegEdge {
  return Object.freeze({
    ...edge,
    validTime: requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(edge.validTime)),
    knowableAt: requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(edge.knowableAt)),
    recordedAt: requireCanonicalCegUtcInstant(canonicalizeCegUtcInstant(edge.recordedAt)),
  });
}