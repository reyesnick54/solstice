import { createHash } from 'node:crypto';

/**
 * Future Merkle-based institutional state roots. This release provides the
 * interface and a deterministic leaf hasher — full tree construction is staged.
 */
export type MerkleMembershipProof = {
  readonly leafIndex: number;
  readonly leafDigest: string;
  readonly siblings: readonly string[];
  readonly rootDigest: string;
};

export type InstitutionalStateRoot = {
  readonly institutionId: string;
  readonly tenantId: string;
  readonly rootDigest: string;
  readonly leafCount: number;
  readonly algorithm: 'sha256-pairwise-v0';
  readonly status: 'PLACEHOLDER' | 'COMPUTED';
};

export function merkleLeafDigest(accountStateCommitment: string): string {
  return createHash('sha256').update(`SUNREY|ATLAS|CLT|MERKLE_LEAF|v0|${accountStateCommitment}`).digest('hex');
}

/**
 * Pairwise Merkle root for sorted leaf digests. Empty input yields genesis zero.
 */
export function computeMerkleRoot(leafDigests: readonly string[]): string {
  if (leafDigests.length === 0) {
    return '0'.repeat(64);
  }
  let level = [...leafDigests];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i]!;
      const right = level[i + 1] ?? left;
      next.push(createHash('sha256').update(`${left}|${right}`).digest('hex'));
    }
    level = next;
  }
  return level[0]!;
}

export function buildInstitutionalStateRoot(input: {
  readonly institutionId: string;
  readonly tenantId: string;
  readonly accountStateCommitments: readonly string[];
}): InstitutionalStateRoot {
  const leaves = input.accountStateCommitments.map((c) => merkleLeafDigest(c));
  return Object.freeze({
    institutionId: input.institutionId,
    tenantId: input.tenantId,
    rootDigest: computeMerkleRoot(leaves),
    leafCount: leaves.length,
    algorithm: 'sha256-pairwise-v0',
    status: leaves.length > 0 ? 'COMPUTED' : 'PLACEHOLDER',
  });
}