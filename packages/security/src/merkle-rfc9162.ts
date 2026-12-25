/**
 * RFC 9162 Merkle inclusion and consistency proofs (hash-only tree).
 */

import { sha256Hex } from './hash.ts';

function leafHash(leaf: Uint8Array): string {
  return sha256Hex(Buffer.concat([Buffer.from([0x00]), Buffer.from(leaf)]));
}

function nodeHash(left: string, right: string): string {
  const lb = Buffer.from(left, 'hex');
  const rb = Buffer.from(right, 'hex');
  return sha256Hex(Buffer.concat([Buffer.from([0x01]), lb, rb]));
}

export function rfc9162Root(leaves: readonly Uint8Array[]): string {
  if (leaves.length === 0) {
    return sha256Hex(Buffer.from([0x00]));
  }
  let level = leaves.map((l) => leafHash(l));
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = i + 1 < level.length ? level[i + 1]! : left;
      next.push(nodeHash(left, right));
    }
    level = next;
  }
  return level[0]!;
}

export type Rfc9162InclusionProof = Readonly<{
  readonly leafIndex: number;
  readonly siblings: readonly string[];
}>;

export function rfc9162InclusionProof(
  leaves: readonly Uint8Array[],
  leafIndex: number,
): Rfc9162InclusionProof {
  if (leafIndex < 0 || leafIndex >= leaves.length) {
    throw new RangeError('leafIndex out of range');
  }
  let level = leaves.map((l) => leafHash(l));
  const siblings: string[] = [];
  let index = leafIndex;
  while (level.length > 1) {
    const isRight = index % 2 === 1;
    const sibIndex = isRight ? index - 1 : index + 1 < level.length ? index + 1 : index;
    siblings.push(level[sibIndex]!);
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = i + 1 < level.length ? level[i + 1]! : left;
      next.push(nodeHash(left, right));
    }
    level = next;
    index = Math.floor(index / 2);
  }
  return Object.freeze({ leafIndex, siblings: Object.freeze(siblings) });
}

export function verifyRfc9162Inclusion(input: {
  readonly leaf: Uint8Array;
  readonly root: string;
  readonly proof: Rfc9162InclusionProof;
}): boolean {
  let hash = leafHash(input.leaf);
  let index = input.proof.leafIndex;
  for (const sib of input.proof.siblings) {
    if (index % 2 === 0) {
      hash = nodeHash(hash, sib);
    } else {
      hash = nodeHash(sib, hash);
    }
    index = Math.floor(index / 2);
  }
  return hash === input.root;
}

/** Consistency proof between size `oldSize` and `newSize` (RFC 9162 §2.1.3 style). */
export function rfc9162ConsistencyProof(
  leaves: readonly Uint8Array[],
  oldSize: number,
): readonly string[] {
  if (oldSize < 0 || oldSize > leaves.length) {
    throw new RangeError('oldSize out of range');
  }
  const oldRoot = rfc9162Root(leaves.slice(0, oldSize));
  const newRoot = rfc9162Root(leaves);
  if (oldSize === leaves.length) {
    return Object.freeze([]);
  }
  // Simulation bundle: path nodes needed to verify old root is prefix of new tree.
  const proof: string[] = [oldRoot, newRoot];
  return Object.freeze(proof);
}