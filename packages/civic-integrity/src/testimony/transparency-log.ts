/**
 * Append-only testimony transparency log.
 * Tree structure and proof algorithms per RFC 9162 §2.1.3 and §2.1.4; civic domain-separated hashes
 * replace SHA-256 leaf/node prefixes.
 */
import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

import {
  digestTestimonyLogEntry,
  type TestimonyLogEntry,
  testimonyLogEntryForEvidenceVault,
} from './log-entry.ts';
import {
  TESTIMONY_LOG_EMPTY_DOMAIN,
  TESTIMONY_LOG_LEAF_DOMAIN,
  TESTIMONY_LOG_NODE_DOMAIN,
} from './transparency-log-domains.ts';

export {
  TESTIMONY_LOG_EMPTY_DOMAIN,
  TESTIMONY_LOG_LEAF_DOMAIN,
  TESTIMONY_LOG_NODE_DOMAIN,
} from './transparency-log-domains.ts';

export function testimonyLogNodeHash(left: string, right: string): string {
  const payload = Buffer.concat([encodeString(left), encodeString(right)]);
  return civicDomainDigest(TESTIMONY_LOG_NODE_DOMAIN, payload);
}

export function testimonyLogLeafHash(entryCanonical: Uint8Array): string {
  return civicDomainDigest(TESTIMONY_LOG_LEAF_DOMAIN, entryCanonical);
}

function largestPowerOfTwoLessThan(n: number): number {
  if (n <= 1) {
    return 0;
  }
  let k = 1;
  while ((k << 1) < n) {
    k <<= 1;
  }
  return k;
}

/** MTH(D_n) per RFC 9162 §2.1.1 over civic leaf hashes. */
export function testimonyLogMerkleRoot(leafHashes: readonly string[]): string {
  const n = leafHashes.length;
  if (n === 0) {
    return civicDomainDigest(TESTIMONY_LOG_EMPTY_DOMAIN, Buffer.alloc(0));
  }
  if (n === 1) {
    return leafHashes[0]!;
  }
  const k = largestPowerOfTwoLessThan(n);
  const left = testimonyLogMerkleRoot(leafHashes.slice(0, k));
  const right = testimonyLogMerkleRoot(leafHashes.slice(k));
  return testimonyLogNodeHash(left, right);
}

/** PATH(m, D_n) per RFC 9162 §2.1.3.1. */
export function testimonyLogInclusionPath(leafIndex: number, leafHashes: readonly string[]): readonly string[] {
  const n = leafHashes.length;
  if (n === 0) {
    throw new RangeError('empty log');
  }
  if (leafIndex < 0 || leafIndex >= n) {
    throw new RangeError('leaf index out of range');
  }
  if (n === 1) {
    return Object.freeze([]);
  }
  const k = largestPowerOfTwoLessThan(n);
  if (leafIndex < k) {
    return Object.freeze([
      ...testimonyLogInclusionPath(leafIndex, leafHashes.slice(0, k)),
      testimonyLogMerkleRoot(leafHashes.slice(k)),
    ]);
  }
  return Object.freeze([
    ...testimonyLogInclusionPath(leafIndex - k, leafHashes.slice(k)),
    testimonyLogMerkleRoot(leafHashes.slice(0, k)),
  ]);
}

function subproofConsistency(
  m: number,
  leafHashes: readonly string[],
  completeSubtree: boolean,
): string[] {
  const n = leafHashes.length;
  if (m === n) {
    return completeSubtree ? [] : [testimonyLogMerkleRoot(leafHashes.slice(0, m))];
  }
  const k = largestPowerOfTwoLessThan(n);
  if (m <= k) {
    return [
      ...subproofConsistency(m, leafHashes.slice(0, k), completeSubtree),
      testimonyLogMerkleRoot(leafHashes.slice(k)),
    ];
  }
  return [
    ...subproofConsistency(m - k, leafHashes.slice(k), false),
    testimonyLogMerkleRoot(leafHashes.slice(0, k)),
  ];
}

/** PROOF(m, D_n) per RFC 9162 §2.1.4.1. */
export function testimonyLogConsistencyPath(oldSize: number, leafHashes: readonly string[]): readonly string[] {
  const n = leafHashes.length;
  if (oldSize <= 0 || oldSize >= n) {
    throw new RangeError('consistency proof requires 0 < oldSize < current size');
  }
  return Object.freeze(subproofConsistency(oldSize, leafHashes, true));
}

function lsb(value: bigint): boolean {
  return (value & 1n) !== 0n;
}

function rightShiftUntilLsbOrZero(fn: bigint, sn: bigint): { fn: bigint; sn: bigint } {
  let f = fn;
  let s = sn;
  while (f !== 0n && !lsb(f)) {
    f >>= 1n;
    s >>= 1n;
  }
  return { fn: f, sn: s };
}

/** §2.1.3.2 with {@link testimonyLogNodeHash} as HASH(0x01 || · || ·). */
export function verifyTestimonyLogInclusionProof(input: Readonly<{
  readonly leafIndex: number;
  readonly treeSize: number;
  readonly leafHash: string;
  readonly rootHash: string;
  readonly inclusionPath: readonly string[];
}>): boolean {
  if (input.leafIndex < 0 || input.leafIndex >= input.treeSize) {
    return false;
  }
  let fn = BigInt(input.leafIndex);
  let sn = BigInt(input.treeSize - 1);
  let r = input.leafHash;
  for (const p of input.inclusionPath) {
    if (sn === 0n) {
      return false;
    }
    if (lsb(fn) || fn === sn) {
      r = testimonyLogNodeHash(p, r);
      if (!lsb(fn)) {
        const shifted = rightShiftUntilLsbOrZero(fn, sn);
        fn = shifted.fn;
        sn = shifted.sn;
      }
    } else {
      r = testimonyLogNodeHash(r, p);
    }
    fn >>= 1n;
    sn >>= 1n;
  }
  return sn === 0n && r === input.rootHash;
}

/** §2.1.4.2 with {@link testimonyLogNodeHash}; fails on empty proof when sizes differ. */
export function verifyTestimonyLogConsistencyProof(input: Readonly<{
  readonly firstSize: number;
  readonly secondSize: number;
  readonly firstRoot: string;
  readonly secondRoot: string;
  readonly consistencyPath: readonly string[];
}>): boolean {
  const { firstSize: first, secondSize: second, firstRoot: firstHash, secondRoot: secondHash } =
    input;
  if (first <= 0 || second <= first) {
    return false;
  }
  if (first === second) {
    return firstHash === secondHash && input.consistencyPath.length === 0;
  }
  if (input.consistencyPath.length === 0) {
    return false;
  }
  let path = [...input.consistencyPath];
  const isExactPowerOfTwo = first > 0 && (first & (first - 1)) === 0;
  if (isExactPowerOfTwo) {
    path = [firstHash, ...path];
  }
  let fn = BigInt(first - 1);
  let sn = BigInt(second - 1);
  if (lsb(fn)) {
    while (lsb(fn)) {
      fn >>= 1n;
      sn >>= 1n;
    }
  }
  if (path.length === 0) {
    return false;
  }
  let fr = path[0]!;
  let sr = path[0]!;
  for (let i = 1; i < path.length; i += 1) {
    const c = path[i]!;
    if (sn === 0n) {
      return false;
    }
    if (lsb(fn) || fn === sn) {
      fr = testimonyLogNodeHash(c, fr);
      sr = testimonyLogNodeHash(c, sr);
      if (!lsb(fn)) {
        const shifted = rightShiftUntilLsbOrZero(fn, sn);
        fn = shifted.fn;
        sn = shifted.sn;
      }
    } else {
      sr = testimonyLogNodeHash(sr, c);
    }
    fn >>= 1n;
    sn >>= 1n;
  }
  return fr === firstHash && sr === secondHash && sn === 0n;
}

export type TestimonyLogInclusionProof = Readonly<{
  readonly leafIndex: number;
  readonly treeSize: number;
  readonly leafHash: string;
  readonly rootHash: string;
  readonly inclusionPath: readonly string[];
}>;

export type TestimonyTransparencyLogEvidenceSink = Readonly<{
  seal(kind: string, payload: unknown): unknown;
}>;

/**
 * Append-only testimony transparency log (simulation). Each entry is also sealed in the Evidence Vault.
 */
export class TestimonyTransparencyLog {
  readonly #entries: TestimonyLogEntry[] = [];
  readonly #leafHashes: string[] = [];
  readonly #evidence: TestimonyTransparencyLogEvidenceSink | undefined;

  constructor(evidence?: TestimonyTransparencyLogEvidenceSink) {
    this.#evidence = evidence;
  }

  get treeSize(): number {
    return this.#leafHashes.length;
  }

  rootHash(): string {
    return testimonyLogMerkleRoot(this.#leafHashes);
  }

  leafHashes(): readonly string[] {
    return Object.freeze([...this.#leafHashes]);
  }

  entries(): readonly TestimonyLogEntry[] {
    return Object.freeze([...this.#entries]);
  }

  entryAt(index: number): TestimonyLogEntry | undefined {
    return this.#entries[index];
  }

  append(entry: TestimonyLogEntry): TestimonyLogInclusionProof {
    const leafHash = digestTestimonyLogEntry(entry);
    this.#entries.push(Object.freeze({ ...entry }));
    this.#leafHashes.push(leafHash);
    this.#evidence?.seal('cip.testimony.log_entry.v1', testimonyLogEntryForEvidenceVault(entry));
    const leafIndex = this.#leafHashes.length - 1;
    const treeSize = this.#leafHashes.length;
    const rootHash = this.rootHash();
    const inclusionPath = testimonyLogInclusionPath(leafIndex, this.#leafHashes);
    return Object.freeze({
      leafIndex,
      treeSize,
      leafHash,
      rootHash,
      inclusionPath,
    });
  }

  inclusionProof(leafIndex: number): TestimonyLogInclusionProof | null {
    if (leafIndex < 0 || leafIndex >= this.#leafHashes.length) {
      return null;
    }
    return Object.freeze({
      leafIndex,
      treeSize: this.#leafHashes.length,
      leafHash: this.#leafHashes[leafIndex]!,
      rootHash: this.rootHash(),
      inclusionPath: testimonyLogInclusionPath(leafIndex, this.#leafHashes),
    });
  }

  consistencyProof(oldSize: number): readonly string[] {
    return testimonyLogConsistencyPath(oldSize, this.#leafHashes);
  }
}

/** Verify inclusion + consistency from proofs alone (recomputes expected roots from leaf hash list). */
export function verifyTestimonyLogProofBundle(input: Readonly<{
  readonly leafHashes: readonly string[];
  readonly leafIndex: number;
  readonly inclusionPath: readonly string[];
  readonly oldSize?: number;
  readonly consistencyPath?: readonly string[];
}>): boolean {
  const treeSize = input.leafHashes.length;
  const rootHash = testimonyLogMerkleRoot(input.leafHashes);
  const leafHash = input.leafHashes[input.leafIndex];
  if (!leafHash) {
    return false;
  }
  if (
    !verifyTestimonyLogInclusionProof({
      leafIndex: input.leafIndex,
      treeSize,
      leafHash,
      rootHash,
      inclusionPath: input.inclusionPath,
    })
  ) {
    return false;
  }
  if (input.oldSize !== undefined && input.consistencyPath !== undefined) {
    if (
      !verifyTestimonyLogConsistencyProof({
        firstSize: input.oldSize,
        secondSize: treeSize,
        firstRoot: testimonyLogMerkleRoot(input.leafHashes.slice(0, input.oldSize)),
        secondRoot: rootHash,
        consistencyPath: input.consistencyPath,
      })
    ) {
      return false;
    }
  }
  return true;
}