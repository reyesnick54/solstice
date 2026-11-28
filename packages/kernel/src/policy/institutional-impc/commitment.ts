import type { UtcInstant } from '../../../../domain/src/time.ts';
import { hashCanonical } from '../hash.ts';
import type { CompiledInstitutionalPolicy, PolicyVersionCommitment } from './types.ts';

export function buildPolicyCommitment(input: {
  readonly compiled: CompiledInstitutionalPolicy;
  readonly at: UtcInstant;
  readonly evidenceStandardRefs: readonly string[];
}): PolicyVersionCommitment {
  const bindingHash = hashCanonical({
    institutionId: input.compiled.institutionId,
    policyId: input.compiled.policyId,
    policyVersion: input.compiled.policyVersion,
    contentHash: input.compiled.contentHash,
    evidenceStandardRefs: input.evidenceStandardRefs,
    committedAt: input.at,
  });

  return Object.freeze({
    institutionId: input.compiled.institutionId,
    policyId: input.compiled.policyId,
    policyVersion: input.compiled.policyVersion,
    contentHash: bindingHash,
    evidenceStandardRefs: Object.freeze([...input.evidenceStandardRefs]),
    committedAt: input.at,
  });
}

export function reconstructPolicyVersion(commitment: PolicyVersionCommitment, compiled: CompiledInstitutionalPolicy): boolean {
  const expected = hashCanonical({
    institutionId: compiled.institutionId,
    policyId: compiled.policyId,
    policyVersion: compiled.policyVersion,
    contentHash: compiled.contentHash,
    evidenceStandardRefs: commitment.evidenceStandardRefs,
    committedAt: commitment.committedAt,
  });
  return commitment.contentHash === expected;
}