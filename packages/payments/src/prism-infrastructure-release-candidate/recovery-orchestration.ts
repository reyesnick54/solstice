import { asUtcInstant } from '../../../domain/src/time.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';

import { mayReleaseReservation } from '../atlas/settlement-resilience/reservation-rules.ts';
import { playbookForIncident } from './provider-playbooks.ts';
import type { ProviderIncidentKind } from './taxonomy.ts';
import type { PrismInfrastructureStore } from './store.ts';
import type { RecoveryActionRecord } from './types.ts';

export type OpenRecoveryInput = {
  readonly actionId: string;
  readonly originalTransactionRef: string;
  readonly lastVerifiedState: string;
  readonly policyRef: string;
  readonly incidentKind: ProviderIncidentKind;
  readonly requiredApprovals: readonly string[];
  readonly evidenceReferences: readonly string[];
  readonly reservationReleased: boolean;
  readonly now: UtcInstant;
};

export type RecoveryOpenResult =
  | { readonly ok: true; readonly action: RecoveryActionRecord }
  | { readonly ok: false; readonly code: string };

export async function openRecoveryAction(
  store: PrismInfrastructureStore,
  input: OpenRecoveryInput,
): Promise<RecoveryOpenResult> {
  const playbook = playbookForIncident(input.incidentKind);
  if (playbook.reservationPolicy === 'HOLD_UNTIL_RESOLVED' && input.reservationReleased) {
    return { ok: false, code: 'RESERVATION_RELEASE_FORBIDDEN' };
  }
  const releaseCheck = mayReleaseReservation({
    recoveryState: 'INVESTIGATION_PENDING',
    failureClassification: 'UNKNOWN_PROVIDER_RESULT',
    uncertainExternal: true,
    externalResultConfirmed: false,
  });
  if (!releaseCheck.allowed && input.reservationReleased) {
    return { ok: false, code: releaseCheck.reason };
  }
  const action: RecoveryActionRecord = Object.freeze({
    actionId: input.actionId,
    originalTransactionRef: input.originalTransactionRef,
    lastVerifiedState: input.lastVerifiedState,
    policyRef: input.policyRef,
    requiredApprovals: Object.freeze([...input.requiredApprovals]),
    approvalSatisfied: input.requiredApprovals.length === 0,
    state: 'PENDING_APPROVAL',
    incidentKind: input.incidentKind,
    evidenceReferences: Object.freeze([...input.evidenceReferences, `playbook:${playbook.incidentKind}`]),
    createdAt: asUtcInstant(input.now),
    updatedAt: asUtcInstant(input.now),
  });
  await store.putRecovery(action);
  return { ok: true, action };
}

export async function advanceRecoveryAfterApproval(
  store: PrismInfrastructureStore,
  actionId: string,
  authorityVerified: boolean,
  now: UtcInstant,
): Promise<RecoveryActionRecord | null> {
  const rows = await store.listRecoveries();
  const current = rows.find((r) => r.actionId === actionId);
  if (!current) {
    return null;
  }
  if (!authorityVerified) {
    const refused = Object.freeze({
      ...current,
      state: 'REFUSED' as const,
      updatedAt: asUtcInstant(now),
    });
    await store.putRecovery(refused);
    return refused;
  }
  const next = Object.freeze({
    ...current,
    approvalSatisfied: true,
    state: 'EXECUTING' as const,
    updatedAt: asUtcInstant(now),
  });
  await store.putRecovery(next);
  const completed = Object.freeze({
    ...next,
    state: 'COMPLETED' as const,
    updatedAt: asUtcInstant(now),
  });
  await store.putRecovery(completed);
  return completed;
}