import { createHash } from 'node:crypto';

import {
  ATLAS_MERKLE_LEAF_DOMAIN,
  ATLAS_MERKLE_NODE_DOMAIN,
  INSTITUTIONAL_MERKLE_PROOF_FORMAT_VERSION,
} from './constants.ts';
import type { InstitutionalMerkleMembershipProof } from './types.ts';

function encodeString(value: string): Buffer {
  const bytes = Buffer.from(value, 'utf8');
  return Buffer.concat([Buffer.from([bytes.length]), bytes]);
}

function encodeBytes(value: Buffer): Buffer {
  return Buffer.concat([Buffer.from([value.length]), value]);
}

function domainHash(domain: string, payload: Buffer): Buffer {
  return createHash('sha256').update(Buffer.concat([encodeString(domain), payload])).digest();
}

export function hexToBytes(hex: string): Buffer {
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new TypeError('expected 32-byte hex digest');
  }
  return Buffer.from(hex, 'hex');
}

export function bytesToHex(bytes: Buffer): string {
  return bytes.toString('hex');
}

export type InstitutionalMerkleLeaf = {
  readonly ordinal: number;
  readonly valueHex: string;
};

export function institutionalLeafHash(ordinal: number, valueHex: string): string {
  const payload = Buffer.concat([
    encodeString(String(ordinal)),
    encodeBytes(hexToBytes(valueHex)),
  ]);
  return bytesToHex(domainHash(ATLAS_MERKLE_LEAF_DOMAIN, payload));
}

export function institutionalMerkleRoot(leaves: readonly InstitutionalMerkleLeaf[]): string {
  const sorted = [...leaves].sort((left, right) => left.ordinal - right.ordinal);
  if (sorted.length === 0) {
    return bytesToHex(domainHash(ATLAS_MERKLE_NODE_DOMAIN, Buffer.from('empty', 'utf8')));
  }
  let level = sorted.map((leaf) => hexToBytes(institutionalLeafHash(leaf.ordinal, leaf.valueHex)));
  while (level.length > 1) {
    const next: Buffer[] = [];
    for (let index = 0; index < level.length; index += 2) {
      if (index + 1 >= level.length) {
        next.push(level[index]!);
        continue;
      }
      const payload = Buffer.concat([encodeBytes(level[index]!), encodeBytes(level[index + 1]!)]);
      next.push(domainHash(ATLAS_MERKLE_NODE_DOMAIN, payload));
    }
    level = next;
  }
  return bytesToHex(level[0]!);
}

function collectSiblings(leafHashes: readonly string[], targetIndex: number): string[] {
  let level = leafHashes.map((hash) => hexToBytes(hash));
  let index = targetIndex;
  const siblings: string[] = [];
  while (level.length > 1) {
    if (index % 2 === 1) {
      siblings.push(bytesToHex(level[index - 1]!));
    } else if (index + 1 < level.length) {
      siblings.push(bytesToHex(level[index + 1]!));
    }
    const next: Buffer[] = [];
    for (let pair = 0; pair < level.length; pair += 2) {
      if (pair + 1 >= level.length) {
        next.push(level[pair]!);
        continue;
      }
      const payload = Buffer.concat([encodeBytes(level[pair]!), encodeBytes(level[pair + 1]!)]);
      next.push(domainHash(ATLAS_MERKLE_NODE_DOMAIN, payload));
    }
    index = Math.floor(index / 2);
    level = next;
  }
  return siblings;
}

export function buildInstitutionalMembershipProof(
  leaves: readonly InstitutionalMerkleLeaf[],
  ordinal: number,
): InstitutionalMerkleMembershipProof {
  const sorted = [...leaves].sort((left, right) => left.ordinal - right.ordinal);
  const index = sorted.findIndex((leaf) => leaf.ordinal === ordinal);
  if (index < 0) {
    throw new Error(`membership proof ordinal not found: ${ordinal}`);
  }
  const leafHashes = sorted.map((leaf) => institutionalLeafHash(leaf.ordinal, leaf.valueHex));
  return Object.freeze({
    proofFormatVersion: INSTITUTIONAL_MERKLE_PROOF_FORMAT_VERSION,
    leafOrdinal: ordinal,
    leafIndex: index,
    leafValueHex: sorted[index]!.valueHex,
    siblings: Object.freeze(collectSiblings(leafHashes, index)),
    leafCount: sorted.length,
  });
}

export function verifyInstitutionalMembershipProof(
  rootHex: string,
  proof: InstitutionalMerkleMembershipProof,
): boolean {
  if (proof.proofFormatVersion !== INSTITUTIONAL_MERKLE_PROOF_FORMAT_VERSION) {
    return false;
  }
  if (proof.leafCount === 0) {
    return false;
  }
  let hash = hexToBytes(institutionalLeafHash(proof.leafOrdinal, proof.leafValueHex));
  let index = proof.leafIndex;
  let width = proof.leafCount;
  let siblingIndex = 0;
  if (proof.leafIndex < 0 || proof.leafIndex >= proof.leafCount) {
    return false;
  }
  while (width > 1) {
    const sibling =
      siblingIndex < proof.siblings.length ? hexToBytes(proof.siblings[siblingIndex]!) : null;
    if (index % 2 === 0) {
      if (index + 1 < width && sibling) {
        siblingIndex += 1;
        hash = domainHash(ATLAS_MERKLE_NODE_DOMAIN, Buffer.concat([encodeBytes(hash), encodeBytes(sibling)]));
      }
    } else if (sibling) {
      siblingIndex += 1;
      hash = domainHash(ATLAS_MERKLE_NODE_DOMAIN, Buffer.concat([encodeBytes(sibling), encodeBytes(hash)]));
    } else {
      return false;
    }
    index = Math.floor(index / 2);
    width = Math.ceil(width / 2);
  }
  return bytesToHex(hash) === rootHex;
}