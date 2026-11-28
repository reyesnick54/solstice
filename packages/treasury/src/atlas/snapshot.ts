import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import { commitAccountState, commitLedgerTwinSnapshot } from './commitment.ts';
import { asLedgerTwinSnapshotId } from './ids.ts';
import { buildInstitutionalStateRoot } from './merkle.ts';
import type { AccountStateClassification } from './taxonomy.ts';
import type { InstitutionalAccountState, InstitutionalLedgerTwinSnapshot } from './clt-types.ts';
import type { InstitutionId, PseudonymousAccountRef, TenantId } from './ids.ts';

export function captureLedgerTwinSnapshot(input: {
  readonly institutionId: InstitutionId;
  readonly tenantId: TenantId;
  readonly accountScope: readonly PseudonymousAccountRef[];
  readonly states: readonly InstitutionalAccountState[];
  readonly capturedAt: UtcInstant;
  readonly verificationStatus: AccountStateClassification;
}): InstitutionalLedgerTwinSnapshot {
  const commitments = input.states.map((s) => commitAccountState(s));
  const observationRefs = [...new Set(input.states.map((s) => s.observationId))];
  const stateVersion = input.states.reduce((max, s) => Math.max(max, s.stateVersion), 0);
  const policyVersion = input.states[0]?.policyVersion ?? 'atlas-clt-policy-v1';
  const partial: Omit<InstitutionalLedgerTwinSnapshot, 'stateCommitment'> = {
    snapshotId: asLedgerTwinSnapshotId(`cltsnap_${randomUUID()}`),
    institutionId: input.institutionId,
    tenantId: input.tenantId,
    accountScope: Object.freeze([...input.accountScope]),
    capturedAt: input.capturedAt,
    stateVersion,
    policyVersion,
    verificationStatus: input.verificationStatus,
    accountStates: Object.freeze([...input.states]),
    observationRefs: Object.freeze(observationRefs),
    merkleRootPlaceholder: null,
  };
  const stateCommitment = commitLedgerTwinSnapshot({ snapshot: partial, accountStateCommitments: commitments });
  const merkle = buildInstitutionalStateRoot({
    institutionId: input.institutionId,
    tenantId: input.tenantId,
    accountStateCommitments: commitments,
  });
  return Object.freeze({
    ...partial,
    stateCommitment,
    merkleRootPlaceholder: merkle.status === 'COMPUTED' ? merkle.rootDigest : null,
  });
}