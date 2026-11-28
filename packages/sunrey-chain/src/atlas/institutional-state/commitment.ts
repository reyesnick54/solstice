import { commitCanonical } from '../../hash.ts';

import {
  ATLAS_COMMITMENT_DOMAIN,
  ATLAS_SUPPORTED_COMMITMENT_ALGORITHMS,
  INSTITUTIONAL_STATE_COMMITMENT_SCHEMA_VERSION,
  type AtlasCommitmentAlgorithmId,
} from './constants.ts';
import { buildCommittedAccountStates } from './account-state.ts';
import { institutionalMerkleRoot, type InstitutionalMerkleLeaf } from './merkle.ts';
import { commitAuthorizedAccountScope, commitInstitutionalPolicy } from './scope.ts';
import type {
  InstitutionalAccountStateInput,
  InstitutionalStateCommitment,
  InstitutionalStateCommitmentInput,
} from './types.ts';

function assertDigest(hex: string, field: string): void {
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new TypeError(`${field} must be a 64-char hex digest`);
  }
}

export function institutionalStateCommitmentMaterial(
  input: InstitutionalStateCommitmentInput,
): string {
  return commitCanonical({
    domain: ATLAS_COMMITMENT_DOMAIN,
    schemaVersion: INSTITUTIONAL_STATE_COMMITMENT_SCHEMA_VERSION,
    institutionId: input.institutionId,
    accountScopeCommitment: input.accountScopeCommitment,
    stateEpoch: input.stateEpoch.toString(),
    snapshotId: input.snapshotId,
    accountStateRoot: input.accountStateRoot,
    sourceEvidenceRoot: input.sourceEvidenceRoot,
    policyCommitment: input.policyCommitment,
    snapshotTimestamp: input.snapshotTimestamp,
    previousCommitmentRef: input.previousCommitmentRef,
    commitmentAlgorithmId: input.commitmentAlgorithmId,
    institutionAttestationRef: input.institutionAttestationRef,
    verificationStatus: input.verificationStatus,
  });
}

export function createInstitutionalStateCommitment(
  input: InstitutionalStateCommitmentInput,
): InstitutionalStateCommitment {
  if (!(ATLAS_SUPPORTED_COMMITMENT_ALGORITHMS as readonly string[]).includes(input.commitmentAlgorithmId)) {
    throw new TypeError(`unsupported commitment algorithm: ${input.commitmentAlgorithmId}`);
  }
  assertDigest(input.accountScopeCommitment, 'accountScopeCommitment');
  assertDigest(input.accountStateRoot, 'accountStateRoot');
  assertDigest(input.sourceEvidenceRoot, 'sourceEvidenceRoot');
  assertDigest(input.policyCommitment, 'policyCommitment');
  if (input.previousCommitmentRef !== null) {
    assertDigest(input.previousCommitmentRef, 'previousCommitmentRef');
  }
  const commitmentHash = institutionalStateCommitmentMaterial(input);
  return Object.freeze({
    schemaVersion: INSTITUTIONAL_STATE_COMMITMENT_SCHEMA_VERSION,
    ...input,
    commitmentHash,
  });
}

export function assertInstitutionalStateCommitment(commitment: InstitutionalStateCommitment): boolean {
  return institutionalStateCommitmentMaterial(commitment) === commitment.commitmentHash;
}

export function accountStateRootFromInputs(
  institutionId: string,
  accounts: readonly InstitutionalAccountStateInput[],
): { readonly root: string; readonly leaves: readonly InstitutionalMerkleLeaf[] } {
  const committed = buildCommittedAccountStates(institutionId, accounts);
  const leaves = committed.map((row) =>
    Object.freeze({
      ordinal: row.ordinal,
      valueHex: row.accountStateCommitment,
    }),
  );
  return Object.freeze({
    root: institutionalMerkleRoot(leaves),
    leaves,
  });
}

export function sourceEvidenceRootFromHashes(hashes: readonly string[]): string {
  for (const hash of hashes) {
    assertDigest(hash, 'sourceEvidenceHash');
  }
  const leaves = [...hashes]
    .sort()
    .map((hash, index) => Object.freeze({ ordinal: index, valueHex: hash }));
  return institutionalMerkleRoot(leaves);
}

export type BuildSnapshotInput = {
  readonly institutionId: string;
  readonly stateEpoch: bigint;
  readonly snapshotId: string;
  readonly snapshotTimestamp: string;
  readonly authorizedAccountRefs: readonly string[];
  readonly accounts: readonly InstitutionalAccountStateInput[];
  readonly policyVersion: string;
  readonly policyBody: unknown;
  readonly sourceEvidenceHashes: readonly string[];
  readonly previousCommitmentRef: string | null;
  readonly commitmentAlgorithmId: AtlasCommitmentAlgorithmId;
  readonly institutionAttestationRef: string | null;
};

export function buildInstitutionalStateCommitment(input: BuildSnapshotInput): InstitutionalStateCommitment {
  const accountScopeCommitment = commitAuthorizedAccountScope(input.institutionId, input.authorizedAccountRefs);
  const policyCommitment = commitInstitutionalPolicy(input.policyVersion, input.policyBody);
  const { root: accountStateRoot } = accountStateRootFromInputs(input.institutionId, input.accounts);
  const sourceEvidenceRoot = sourceEvidenceRootFromHashes(input.sourceEvidenceHashes);
  return createInstitutionalStateCommitment({
    institutionId: input.institutionId,
    accountScopeCommitment,
    stateEpoch: input.stateEpoch,
    snapshotId: input.snapshotId,
    accountStateRoot,
    sourceEvidenceRoot,
    policyCommitment,
    snapshotTimestamp: input.snapshotTimestamp,
    previousCommitmentRef: input.previousCommitmentRef,
    commitmentAlgorithmId: input.commitmentAlgorithmId,
    institutionAttestationRef: input.institutionAttestationRef,
    verificationStatus: 'PENDING',
  });
}