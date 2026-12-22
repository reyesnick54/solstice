import { createHash } from 'node:crypto';

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

/** Code-unit order (never locale-aware); equals byte order for lowercase hex digests. */
function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function internalHash(left: string, right: string): string {
  const payload = Buffer.concat([encodeString(left), encodeString(right)]);
  return civicDomainDigest('sunrey/civic/evidence_batch_internal/v1', payload);
}

export function civicEvidenceBatchRoot(leafDigests: readonly string[]): string {
  if (leafDigests.length === 0) {
    return civicDomainDigest('sunrey/civic/evidence_batch_root/v1', Buffer.from('empty', 'utf8'));
  }
  let level = [...leafDigests].sort();
  while (level.length > 1) {
    const next: string[] = [];
    for (let index = 0; index < level.length; index += 2) {
      if (index + 1 >= level.length) {
        next.push(level[index]!);
        continue;
      }
      next.push(internalHash(level[index]!, level[index + 1]!));
    }
    level = next;
  }
  const rootPayload = encodeString(level[0]!);
  return civicDomainDigest('sunrey/civic/evidence_batch_root/v1', rootPayload);
}

export function stableLeafOrder<T>(items: readonly T[], key: (item: T) => string): readonly T[] {
  return Object.freeze([...items].sort((a, b) => compareCodeUnits(key(a), key(b))));
}

export function hashSortedHexList(values: readonly string[]): string {
  const payload = Buffer.from(values.join('\n'), 'utf8');
  return createHash('sha256').update(payload).digest('hex');
}

export type CivicMerkleInclusionProof = Readonly<{
  readonly leafDigest: string;
  readonly leafIndex: number;
  readonly siblings: readonly string[];
}>;

function civicMerkleParent(left: string, right: string): string {
  return internalHash(left, right);
}

/** Inclusion proof for leaves hashed with {@link civicEvidenceBatchRoot} (sorted leaves, odd carry). */
export function civicEvidenceBatchInclusionProof(
  leafDigests: readonly string[],
  leafDigest: string,
): CivicMerkleInclusionProof | null {
  const sorted = [...leafDigests].sort(compareCodeUnits);
  const leafIndex = sorted.indexOf(leafDigest);
  if (leafIndex < 0) {
    return null;
  }
  const siblings: string[] = [];
  let level = sorted;
  let index = leafIndex;
  while (level.length > 1) {
    const siblingIndex = index % 2 === 0 ? index + 1 : index - 1;
    if (siblingIndex < level.length) {
      siblings.push(level[siblingIndex]!);
    }
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 >= level.length) {
        next.push(level[i]!);
        continue;
      }
      next.push(civicMerkleParent(level[i]!, level[i + 1]!));
    }
    level = next;
    index = Math.floor(index / 2);
  }
  return Object.freeze({
    leafDigest,
    leafIndex,
    siblings: Object.freeze(siblings),
  });
}

export function verifyCivicEvidenceBatchInclusion(
  root: string,
  proof: CivicMerkleInclusionProof,
  sortedLeafDigests: readonly string[],
): boolean {
  if (proof.leafIndex < 0 || proof.leafIndex >= sortedLeafDigests.length) {
    return false;
  }
  if (sortedLeafDigests[proof.leafIndex] !== proof.leafDigest) {
    return false;
  }
  let hash = proof.leafDigest;
  let index = proof.leafIndex;
  let level = [...sortedLeafDigests].sort(compareCodeUnits);
  let siblingCursor = 0;
  while (level.length > 1) {
    const siblingIndex = index % 2 === 0 ? index + 1 : index - 1;
    if (siblingIndex < level.length) {
      const sibling = proof.siblings[siblingCursor];
      if (!sibling || sibling !== level[siblingIndex]) {
        return false;
      }
      hash = index % 2 === 0 ? civicMerkleParent(hash, sibling) : civicMerkleParent(sibling, hash);
      siblingCursor += 1;
    }
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 >= level.length) {
        next.push(level[i]!);
        continue;
      }
      next.push(civicMerkleParent(level[i]!, level[i + 1]!));
    }
    level = next;
    index = Math.floor(index / 2);
  }
  if (siblingCursor !== proof.siblings.length) {
    return false;
  }
  const rootPayload = encodeString(hash);
  const computed = civicDomainDigest('sunrey/civic/evidence_batch_root/v1', rootPayload);
  return computed === root;
}