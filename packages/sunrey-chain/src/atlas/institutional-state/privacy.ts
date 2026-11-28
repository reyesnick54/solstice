import { scanForForbiddenBlockPayload } from '../../evidence-commitments/privacy.ts';

import { ATLAS_DISCLOSURE_FIELDS, type AtlasVerificationPurpose } from './constants.ts';
import type { InstitutionalMerkleMembershipProof, InstitutionalStateCommitment, PrivacyAwareProofBundle } from './types.ts';
import type { EvidenceVerificationResult } from './types.ts';

const FORBIDDEN_ATLAS_PAYLOAD_KEYS = new Set([
  'accountScopeRef',
  'totalMinor',
  'classBreakdownMinor',
  'iban',
  'rawAccountId',
  'balance',
  'transactionDetails',
]);

export function assertAtlasProofPrivacySafe(value: unknown): void {
  const violations = scanForForbiddenBlockPayload(value);
  if (violations.length > 0) {
    throw new Error(`atlas proof contains forbidden sensitive fields: ${violations.join(', ')}`);
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      if (FORBIDDEN_ATLAS_PAYLOAD_KEYS.has(key)) {
        throw new Error(`atlas proof contains forbidden field: ${key}`);
      }
    }
  }
}

export function buildPrivacyAwareProofBundle(input: {
  readonly purpose: AtlasVerificationPurpose;
  readonly commitment: InstitutionalStateCommitment;
  readonly assurance: EvidenceVerificationResult;
  readonly membershipProof: InstitutionalMerkleMembershipProof | null;
}): PrivacyAwareProofBundle {
  const allowed = new Set(ATLAS_DISCLOSURE_FIELDS[input.purpose]);
  const disclosed: Record<string, string | null> = {};
  const source: Record<string, string | null | bigint> = {
    commitmentHash: input.commitment.commitmentHash,
    accountStateRoot: input.commitment.accountStateRoot,
    sourceEvidenceRoot: input.commitment.sourceEvidenceRoot,
    policyCommitment: input.commitment.policyCommitment,
    accountScopeCommitment: input.commitment.accountScopeCommitment,
    verificationStatus: input.commitment.verificationStatus,
    previousCommitmentRef: input.commitment.previousCommitmentRef,
    snapshotTimestamp: input.commitment.snapshotTimestamp,
    epoch: input.commitment.stateEpoch,
  };
  for (const field of allowed) {
    const raw = source[field];
    disclosed[field] = raw === undefined || raw === null ? null : String(raw);
  }
  const bundle = Object.freeze({
    purpose: input.purpose,
    commitment: Object.freeze({
      commitmentHash: input.commitment.commitmentHash,
      institutionId: input.commitment.institutionId,
      stateEpoch: input.commitment.stateEpoch.toString(),
    }),
    disclosedFields: Object.freeze(disclosed),
    membershipProof: input.purpose === 'AUDITOR_INTEGRITY' ? input.membershipProof : null,
    assurance: input.assurance,
  });
  assertAtlasProofPrivacySafe(bundle);
  return bundle;
}