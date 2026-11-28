import { performance } from 'node:perf_hooks';

import {
  assertInstitutionalStateCommitment,
  buildInstitutionalStateCommitment,
  type BuildSnapshotInput,
} from './commitment.ts';
import { buildInstitutionalMembershipProof, verifyInstitutionalMembershipProof } from './merkle.ts';
import { buildPrivacyAwareProofBundle } from './privacy.ts';
import { evaluateInstitutionalEvidence, type EvidenceVerificationSecrets } from './verification-engine.ts';
import { verifyEpochConsistency, verifyHistoricalStateCommitment } from './epoch.ts';
import type { InstitutionalMerkleLeaf } from './merkle.ts';
import type {
  EvidenceVerificationContext,
  InstitutionalStateCommitment,
  PrivacyAwareProofBundle,
} from './types.ts';
import type { AtlasVerificationPurpose } from './constants.ts';

export type ExportProofInput = {
  readonly purpose: AtlasVerificationPurpose;
  readonly commitment: InstitutionalStateCommitment;
  readonly leaves: readonly InstitutionalMerkleLeaf[];
  readonly leafOrdinal: number;
  readonly context: EvidenceVerificationContext;
  readonly secrets: EvidenceVerificationSecrets;
  readonly authorizedAccountRefs: readonly string[];
};

export type ExportProofResult = {
  readonly bundle: PrivacyAwareProofBundle;
  readonly generationMs: number;
};

export function exportInstitutionalProof(input: ExportProofInput): ExportProofResult {
  const start = performance.now();
  const assurance = evaluateInstitutionalEvidence(input.context, input.secrets, input.authorizedAccountRefs);
  const membershipProof =
    input.leaves.length > 0
      ? buildInstitutionalMembershipProof(input.leaves, input.leafOrdinal)
      : null;
  const bundle = buildPrivacyAwareProofBundle({
    purpose: input.purpose,
    commitment: input.commitment,
    assurance,
    membershipProof,
  });
  return Object.freeze({
    bundle,
    generationMs: performance.now() - start,
  });
}

export type VerifyExportedProofInput = {
  readonly bundle: PrivacyAwareProofBundle;
  readonly accountStateRoot: string;
};

export type VerifyExportedProofResult = {
  readonly valid: boolean;
  readonly verificationMs: number;
};

export function verifyExportedInstitutionalProof(input: VerifyExportedProofInput): VerifyExportedProofResult {
  const start = performance.now();
  let valid = input.bundle.assurance.commitmentIntact;
  if (input.bundle.membershipProof) {
    valid =
      valid &&
      verifyInstitutionalMembershipProof(input.accountStateRoot, input.bundle.membershipProof);
  }
  valid = valid && !input.bundle.assurance.economicTruthProven;
  return Object.freeze({
    valid,
    verificationMs: performance.now() - start,
  });
}

export function verifyInstitutionalSnapshotChain(
  commitments: readonly InstitutionalStateCommitment[],
): { readonly valid: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  for (let index = 0; index < commitments.length; index += 1) {
    const current = commitments[index]!;
    const previous = index === 0 ? null : commitments[index - 1]!;
    const historical = verifyHistoricalStateCommitment(current, previous);
    if (!historical.valid) {
      reasons.push(...historical.reasons.map((code) => `epoch-${index}:${code}`));
    }
    if (index > 0) {
      const prior = commitments[index - 1]!;
      const consistency = verifyEpochConsistency(prior, current);
      if (!consistency.consistent) {
        reasons.push(...consistency.reasons.map((code) => `consistency-${index}:${code}`));
      }
    }
    if (!assertInstitutionalStateCommitment(current)) {
      reasons.push(`tamper-${index}`);
    }
  }
  return Object.freeze({ valid: reasons.length === 0, reasons: Object.freeze(reasons) });
}

export { buildInstitutionalStateCommitment, type BuildSnapshotInput };