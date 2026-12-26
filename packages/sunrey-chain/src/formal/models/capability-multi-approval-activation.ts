import type { FormalModel, Transition } from '../explore.ts';
import type { FormalModelBounds } from '../types.ts';

export type MultiApprovalActivationState = {
  readonly lifecycle:
    | 'LICENSE_REQUIRED'
    | 'EVIDENCE_ASSEMBLED'
    | 'UNDER_REVIEW'
    | 'APPROVED'
    | 'SCHEDULED'
    | 'ACTIVE'
    | 'SUSPENDED'
    | 'REVOKED';
  readonly aiActor: boolean;
  readonly evidenceComplete: boolean;
  readonly approvalsDistinct: boolean;
  readonly timeLockElapsed: boolean;
  readonly suspended: boolean;
};

export function createCapabilityMultiApprovalActivationModel(
  bounds: FormalModelBounds,
): FormalModel<MultiApprovalActivationState> {
  const maxHeight = Math.max(bounds.maxHeight ?? 3, 3);
  return {
    modelId: 'CAPABILITY_MULTI_APPROVAL_ACTIVATION',
    modelVersion: '1.0.0',
    bounds: { maxHeight, validators: 3 },
    init: () => ({
      lifecycle: 'LICENSE_REQUIRED',
      aiActor: false,
      evidenceComplete: false,
      approvalsDistinct: false,
      timeLockElapsed: false,
      suspended: false,
    }),
    next: (state) => {
      const out: Transition<MultiApprovalActivationState>[] = [];
      out.push({ name: 'AssembleEvidence', next: { ...state, evidenceComplete: true, lifecycle: 'EVIDENCE_ASSEMBLED' } });
      out.push({
        name: 'AiObserved',
        next: {
          ...state,
          aiActor: true,
          approvalsDistinct: false,
          lifecycle:
            state.lifecycle === 'ACTIVE' || state.lifecycle === 'APPROVED' || state.lifecycle === 'SCHEDULED'
              ? 'UNDER_REVIEW'
              : state.lifecycle,
        },
      });
      if (!state.aiActor && state.evidenceComplete) {
        out.push({
          name: 'DistinctApprovals',
          next: { ...state, approvalsDistinct: true, lifecycle: 'APPROVED' },
        });
      }
      if (state.approvalsDistinct && !state.aiActor) {
        out.push({ name: 'Schedule', next: { ...state, lifecycle: 'SCHEDULED' } });
      }
      if (
        state.lifecycle === 'SCHEDULED' &&
        state.timeLockElapsed &&
        !state.suspended &&
        state.approvalsDistinct &&
        state.evidenceComplete
      ) {
        out.push({ name: 'Activate', next: { ...state, lifecycle: 'ACTIVE' } });
      }
      out.push({ name: 'TimeLockElapsed', next: { ...state, timeLockElapsed: true } });
      out.push({
        name: 'Veto',
        next: { ...state, lifecycle: 'UNDER_REVIEW', timeLockElapsed: false, approvalsDistinct: false },
      });
      out.push({ name: 'Suspend', next: { ...state, lifecycle: 'SUSPENDED', suspended: true } });
      if (state.aiActor) {
        out.push({ name: 'RefuseAiApprove', next: null });
      }
      if (!state.evidenceComplete && state.lifecycle === 'ACTIVE') {
        out.push({ name: 'RefuseActiveWithoutEvidence', next: null });
      }
      return out;
    },
    key: (state) =>
      `${state.lifecycle}|${state.aiActor}|${state.evidenceComplete}|${state.approvalsDistinct}|${state.timeLockElapsed}|${state.suspended}`,
    invariants: {
      NO_ACTIVE_WITHOUT_EVIDENCE: (state) => state.lifecycle !== 'ACTIVE' || state.evidenceComplete,
      NO_ACTIVE_WITHOUT_APPROVALS: (state) => state.lifecycle !== 'ACTIVE' || state.approvalsDistinct,
      AI_NEVER_APPROVES: (state) => !(state.aiActor && state.approvalsDistinct),
      TIME_LOCK_BEFORE_ACTIVE: (state) => state.lifecycle !== 'ACTIVE' || state.timeLockElapsed,
      SUSPEND_POSSIBLE: (state) => state.lifecycle !== 'REVOKED' || state.suspended,
    },
  };
}