import { materialChangeInvalidatesAuthorization, extractMaterialTerms } from './commitment.ts';
import { assertEscLifecycleTransition } from './lifecycle.ts';
import {
  InMemoryEscCapsuleStore,
  sealCapsuleToEvidenceVault,
  sealEscLifecycleTransition,
  type EscEvidenceSealer,
} from './store.ts';
import { signEconomicSettlementCapsule, type BuildEscCapsuleInput } from './signing.ts';
import {
  assertCapsuleReadyForExecution,
  evaluateCapsuleExecutionGate,
  verifyEconomicSettlementCapsule,
} from './verification.ts';
import type {
  EconomicSettlementCapsule,
  EscCapsuleLifecycleHistoryEntry,
  EscExecutionGateInput,
  EscSigningCredential,
  EscVerificationContext,
} from './types.ts';

export type PrismEscService = {
  readonly store: InMemoryEscCapsuleStore;
  createDraft(input: BuildEscCapsuleInput, credential: EscSigningCredential): EconomicSettlementCapsule;
  transition(
    capsuleId: string,
    toStatus: EconomicSettlementCapsule['lifecycleStatus'],
    at: string,
    reason: string,
  ): EconomicSettlementCapsule;
  bindAuthorization(
    capsuleId: string,
    executionAuthorizationRef: string,
    credential: EscSigningCredential,
  ): EconomicSettlementCapsule;
  verify(capsule: EconomicSettlementCapsule, context: EscVerificationContext, credential: EscSigningCredential): ReturnType<
    typeof verifyEconomicSettlementCapsule
  >;
  gateExecution(input: EscExecutionGateInput): ReturnType<typeof evaluateCapsuleExecutionGate>;
  executeVerified(
    capsuleId: string,
    gate: EscExecutionGateInput,
    context: EscVerificationContext,
    credential: EscSigningCredential,
    at: string,
  ): EconomicSettlementCapsule;
  invalidateOnMaterialChange(
    capsuleId: string,
    nextDraft: BuildEscCapsuleInput,
    credential: EscSigningCredential,
    at: string,
  ): EconomicSettlementCapsule;
};

export function createPrismEscService(evidence?: EscEvidenceSealer): PrismEscService {
  const store = new InMemoryEscCapsuleStore();

  const appendHistory = (
    capsule: EconomicSettlementCapsule,
    from: EconomicSettlementCapsule['lifecycleStatus'] | null,
    to: EconomicSettlementCapsule['lifecycleStatus'],
    at: string,
    reason: string,
  ): void => {
    const entry: EscCapsuleLifecycleHistoryEntry = Object.freeze({
      capsuleId: capsule.capsuleId,
      fromStatus: from,
      toStatus: to,
      transitionedAt: at,
      reason,
      materialTermsCommitment: capsule.materialTermsCommitment,
      sealedEvidenceRef:
        evidence === undefined
          ? null
          : sealEscLifecycleTransition(evidence, {
              capsuleId: capsule.capsuleId,
              fromStatus: from,
              toStatus: to,
              transitionedAt: at,
              reason,
              materialTermsCommitment: capsule.materialTermsCommitment,
              sealedEvidenceRef: null,
            }),
    });
    store.appendLifecycle(entry);
  };

  return Object.freeze({
    store,
    createDraft(input, credential) {
      const capsule = signEconomicSettlementCapsule(
        { ...input, lifecycleStatus: input.lifecycleStatus ?? 'DRAFT' },
        credential,
      );
      store.persistCapsule(capsule);
      if (evidence) {
        sealCapsuleToEvidenceVault(evidence, capsule);
      }
      appendHistory(capsule, null, capsule.lifecycleStatus, input.createdAt, 'CREATED');
      return capsule;
    },
    transition(capsuleId, toStatus, at, reason) {
      const current = store.getCapsule(capsuleId);
      if (current === null) {
        throw new Error('capsule not found');
      }
      assertEscLifecycleTransition(current.lifecycleStatus, toStatus);
      const next = Object.freeze({ ...current, lifecycleStatus: toStatus });
      store.persistCapsule(next);
      appendHistory(next, current.lifecycleStatus, toStatus, at, reason);
      return next;
    },
    bindAuthorization(capsuleId, executionAuthorizationRef, credential) {
      const current = store.getCapsule(capsuleId);
      if (current === null) {
        throw new Error('capsule not found');
      }
      const rebound = signEconomicSettlementCapsule(
        {
          ...current,
          executionAuthorizationRef,
          lifecycleStatus: current.lifecycleStatus,
        },
        credential,
      );
      store.persistCapsule(rebound);
      return rebound;
    },
    verify(capsule, context, credential) {
      const snap = store.snapshot();
      return verifyEconomicSettlementCapsule({
        capsule,
        credential,
        context: {
          ...context,
          nonceOwners: snap.nonceOwners,
          idempotencyOwners: snap.idempotencyOwners,
          executedCapsuleIds: snap.executedCapsuleIds,
          revokedCapsuleIds: snap.revokedCapsuleIds,
        },
      });
    },
    gateExecution(input) {
      return evaluateCapsuleExecutionGate(input);
    },
    executeVerified(capsuleId, gate, context, credential, at) {
      const capsule = store.getCapsule(capsuleId);
      if (capsule === null) {
        throw new Error('capsule not found');
      }
      const snap = store.snapshot();
      const verification = verifyEconomicSettlementCapsule({
        capsule,
        credential,
        context: {
          ...context,
          nonceOwners: snap.nonceOwners,
          idempotencyOwners: snap.idempotencyOwners,
          executedCapsuleIds: snap.executedCapsuleIds,
          revokedCapsuleIds: snap.revokedCapsuleIds,
        },
      });
      assertCapsuleReadyForExecution(capsule, verification);
      const gateResult = evaluateCapsuleExecutionGate(gate);
      if (!gateResult.permitted) {
        throw new Error(`execution gate refused: ${gateResult.reasons.join(',')}`);
      }
      const executing = Object.freeze({ ...capsule, lifecycleStatus: 'EXECUTING' as const, executedAt: at });
      store.persistCapsule(executing);
      appendHistory(executing, capsule.lifecycleStatus, 'EXECUTING', at, 'EXECUTION_STARTED');
      store.markExecuted(capsuleId);
      const finalized = Object.freeze({ ...executing, lifecycleStatus: 'FINALIZED' as const });
      store.persistCapsule(finalized);
      appendHistory(finalized, 'EXECUTING', 'FINALIZED', at, 'EXECUTION_FINALIZED');
      return finalized;
    },
    invalidateOnMaterialChange(capsuleId, nextDraft, credential, at) {
      const current = store.getCapsule(capsuleId);
      if (current === null) {
        throw new Error('capsule not found');
      }
      const prior = extractMaterialTerms(current);
      const draftCapsule = signEconomicSettlementCapsule(nextDraft, credential);
      const next = extractMaterialTerms(draftCapsule);
      const invalidated = materialChangeInvalidatesAuthorization(
        prior,
        next,
        current.executionAuthorizationRef,
        draftCapsule.executionAuthorizationRef,
      );
      if (!invalidated) {
        return current;
      }
      const marked = Object.freeze({
        ...current,
        invalidatedAt: at,
        lifecycleStatus: 'AUTHORIZATION_PENDING' as const,
        authorizationBindingDigest: null,
        executionAuthorizationRef: null,
      });
      store.persistCapsule(marked);
      appendHistory(marked, current.lifecycleStatus, 'AUTHORIZATION_PENDING', at, 'MATERIAL_CHANGE_INVALIDATES_AUTHORIZATION');
      return marked;
    },
  });
}