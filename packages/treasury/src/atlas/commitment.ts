import { createHash, randomBytes } from 'node:crypto';

import type { InstitutionalAccountState, InstitutionalLedgerTwinSnapshot } from './clt-types.ts';

const CLT_DOMAIN_PUBLIC = 'SUNREY|ATLAS|CLT|SNAPSHOT|v1';
const CLT_DOMAIN_SENSITIVE = 'SUNREY|ATLAS|CLT|ACCOUNT|v1';

function canonicalBigint(value: bigint | null): string | null {
  return value === null ? null : value.toString();
}

export function canonicalizeAccountState(state: InstitutionalAccountState): string {
  return JSON.stringify({
    institutionId: state.institutionId,
    tenantId: state.tenantId,
    pseudonymousAccountRef: state.pseudonymousAccountRef,
    currency: state.currency,
    reportedLedgerBalanceMinor: canonicalBigint(state.reportedLedgerBalanceMinor),
    reportedAvailableBalanceMinor: canonicalBigint(state.reportedAvailableBalanceMinor),
    reservedBalanceMinor: canonicalBigint(state.reservedBalanceMinor),
    restrictedBalanceMinor: canonicalBigint(state.restrictedBalanceMinor),
    sourceEventSequence: canonicalBigint(state.sourceEventSequence),
    sourceTimestamp: state.sourceTimestamp,
    observationTimestamp: state.observationTimestamp,
    sourceEvidenceRef: state.sourceEvidenceRef,
    attestationStatus: state.attestationStatus,
    reconciliationStatus: state.reconciliationStatus,
    policyVersion: state.policyVersion,
    stateVersion: state.stateVersion,
    classification: state.classification,
    sequenceAssurance: state.sequenceAssurance,
    observationId: state.observationId,
    stateVersionId: state.stateVersionId,
  });
}

/**
 * Deterministic commitment for identical account-state inputs.
 */
export function commitAccountState(state: InstitutionalAccountState): string {
  return createHash('sha256').update(`${CLT_DOMAIN_PUBLIC}\n${canonicalizeAccountState(state)}`).digest('hex');
}

/**
 * Hiding commitment for pseudonymous account refs (low-entropy protection).
 */
export function commitPseudonymousAccountRef(ref: string, salt: string): string {
  return createHash('sha256').update(`${CLT_DOMAIN_SENSITIVE}|${salt}|${ref}`).digest('hex');
}

export function randomCommitmentSalt(): string {
  return randomBytes(32).toString('hex');
}

export function commitLedgerTwinSnapshot(input: {
  readonly snapshot: Omit<InstitutionalLedgerTwinSnapshot, 'stateCommitment'>;
  readonly accountStateCommitments: readonly string[];
}): string {
  const material = JSON.stringify({
    domain: CLT_DOMAIN_PUBLIC,
    snapshotId: input.snapshot.snapshotId,
    institutionId: input.snapshot.institutionId,
    tenantId: input.snapshot.tenantId,
    accountScope: [...input.snapshot.accountScope].sort(),
    capturedAt: input.snapshot.capturedAt,
    stateVersion: input.snapshot.stateVersion,
    policyVersion: input.snapshot.policyVersion,
    verificationStatus: input.snapshot.verificationStatus,
    observationRefs: [...input.snapshot.observationRefs].sort(),
    accountStateCommitments: [...input.accountStateCommitments].sort(),
  });
  return createHash('sha256').update(material).digest('hex');
}