/**
 * RFC 9162–style Merkle tree hashing for inclusion and consistency proofs.
 */

import { createHash } from 'node:crypto';

function leafHash(leaf: Buffer): Buffer {
  return createHash('sha256').update(Buffer.from([0x00])).update(leaf).digest();
}

function nodeHash(left: Buffer, right: Buffer): Buffer {
  return createHash('sha256').update(Buffer.from([0x01])).update(left).update(right).digest();
}

export type Rfc9162MerkleTreeV1 = Readonly<{
  readonly schemaVersion: 'security.rfc9162.merkle_tree.v1';
  readonly leaves: readonly string[];
}>;

export function rfc9162MerkleRoot(leafDigestsHex: readonly string[]): string {
  if (leafDigestsHex.length === 0) {
    return createHash('sha256').digest('hex');
  }
  let level: Buffer[] = leafDigestsHex.map((hex) => Buffer.from(hex, 'hex'));
  while (level.length > 1) {
    const next: Buffer[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 >= level.length) {
        next.push(level[i]!);
        continue;
      }
      next.push(nodeHash(level[i]!, level[i + 1]!));
    }
    level = next;
  }
  return level[0]!.toString('hex');
}

export type Rfc9162InclusionProof = Readonly<{
  readonly leafIndex: number;
  readonly siblings: readonly string[];
}>;

export function rfc9162InclusionProof(leafDigestsHex: readonly string[], leafIndex: number): Rfc9162InclusionProof | null {
  if (leafIndex < 0 || leafIndex >= leafDigestsHex.length) {
    return null;
  }
  const siblings: string[] = [];
  let level: Buffer[] = leafDigestsHex.map((hex) => Buffer.from(hex, 'hex'));
  let index = leafIndex;
  while (level.length > 1) {
    const siblingIndex = index % 2 === 0 ? index + 1 : index - 1;
    if (siblingIndex < level.length) {
      siblings.push(level[siblingIndex]!.toString('hex'));
    }
    const next: Buffer[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 >= level.length) {
        next.push(level[i]!);
        continue;
      }
      next.push(nodeHash(level[i]!, level[i + 1]!));
    }
    level = next;
    index = Math.floor(index / 2);
  }
  return Object.freeze({ leafIndex, siblings: Object.freeze(siblings) });
}

export function rfc9162VerifyInclusion(input: {
  readonly rootHex: string;
  readonly leafHex: string;
  readonly proof: Rfc9162InclusionProof;
}): boolean {
  let acc = Buffer.from(input.leafHex, 'hex');
  let index = input.proof.leafIndex;
  for (const siblingHex of input.proof.siblings) {
    const sibling = Buffer.from(siblingHex, 'hex');
    acc = index % 2 === 0 ? nodeHash(acc, sibling) : nodeHash(sibling, acc);
    index = Math.floor(index / 2);
  }
  return acc.toString('hex') === input.rootHex;
}

export type Rfc9162ConsistencyProof = Readonly<{
  readonly firstRootHex: string;
  readonly secondRootHex: string;
  readonly proofNodes: readonly string[];
}>;

/** Consistency proof between two tree sizes (first size must be <= second, same prefix leaves). */
export function rfc9162ConsistencyProof(
  firstSize: number,
  leafDigestsHex: readonly string[],
): Rfc9162ConsistencyProof | null {
  if (firstSize < 0 || firstSize > leafDigestsHex.length) {
    return null;
  }
  const firstRoot = rfc9162MerkleRoot(leafDigestsHex.slice(0, firstSize));
  const secondRoot = rfc9162MerkleRoot(leafDigestsHex);
  if (firstSize === leafDigestsHex.length) {
    return Object.freeze({ firstRootHex: firstRoot, secondRootHex: secondRoot, proofNodes: Object.freeze([]) });
  }
  const proofNodes: string[] = [];
  let level: Buffer[] = leafDigestsHex.map((hex) => Buffer.from(hex, 'hex'));
  let m = firstSize;
  while (m < level.length) {
  const siblingIndex = m % 2 === 0 ? m + 1 : m - 1;
  if (siblingIndex < level.length) {
      proofNodes.push(level[siblingIndex]!.toString('hex'));
    }
    const next: Buffer[] = [];
    for (let i = 0; i < level.length; i += 2) {
      if (i + 1 >= level.length) {
        next.push(level[i]!);
        continue;
      }
      next.push(nodeHash(level[i]!, level[i + 1]!));
    }
    level = next;
    m = Math.ceil(m / 2);
  }
  return Object.freeze({ firstRootHex: firstRoot, secondRootHex: secondRoot, proofNodes: Object.freeze(proofNodes) });
}

export function rfc9162LeafDigestHex(payload: Buffer): string {
  return leafHash(payload).toString('hex');
}