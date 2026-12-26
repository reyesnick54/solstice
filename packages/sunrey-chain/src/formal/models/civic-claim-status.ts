import type { FormalModel, Transition } from '../explore.ts';
import type { FormalModelBounds } from '../types.ts';

/** Must stay aligned with packages/civic-integrity/src/status/transitions.ts ALLOWED_TRANSITIONS. */
export const FORMAL_CIVIC_CLAIM_TRANSITION_TABLE: Readonly<Record<string, readonly string[]>> = Object.freeze({
  PROPOSED: Object.freeze(['UNDER_VERIFICATION', 'ABSTAINED', 'SUPERSEDED']),
  ABSTAINED: Object.freeze(['UNDER_VERIFICATION', 'SUPERSEDED', 'PROPOSED']),
  UNDER_VERIFICATION: Object.freeze(['CORROBORATED', 'DISPUTED', 'OPEN', 'NEEDS_EVIDENCE', 'ABSTAINED']),
  NEEDS_EVIDENCE: Object.freeze(['UNDER_VERIFICATION', 'CHALLENGED', 'SUPERSEDED']),
  OPEN: Object.freeze(['UNDER_VERIFICATION', 'CHALLENGED', 'SUPERSEDED']),
  DISPUTED: Object.freeze(['UNDER_VERIFICATION', 'CHALLENGED', 'SUPERSEDED']),
  CORROBORATED: Object.freeze(['CHALLENGED', 'SUPERSEDED']),
  CHALLENGED: Object.freeze(['CORROBORATED', 'DISPUTED', 'OPEN', 'NEEDS_EVIDENCE', 'SUPERSEDED']),
  SUPERSEDED: Object.freeze([]),
});

const GATE_REQUIRED = new Set(['UNDER_VERIFICATION', 'CHALLENGED']);

export type CivicClaimStatusState = {
  readonly status: keyof typeof FORMAL_CIVIC_CLAIM_TRANSITION_TABLE;
  readonly historyLen: number;
  readonly postIntake: boolean;
  readonly rebuttalCycle: number;
  readonly lastChangeViaGate: boolean;
  readonly allowAiStatus: boolean;
};

function legalTargets(from: CivicClaimStatusState['status']): readonly CivicClaimStatusState['status'][] {
  return FORMAL_CIVIC_CLAIM_TRANSITION_TABLE[from] as CivicClaimStatusState['status'][];
}

function applyLegal(
  state: CivicClaimStatusState,
  to: CivicClaimStatusState['status'],
  viaGate: boolean,
): CivicClaimStatusState {
  return {
    ...state,
    status: to,
    historyLen: state.historyLen + 1,
    postIntake: state.postIntake || state.status === 'PROPOSED',
    rebuttalCycle: to === 'CHALLENGED' ? state.rebuttalCycle + 1 : state.rebuttalCycle,
    lastChangeViaGate: viaGate,
  };
}

function buildNext(state: CivicClaimStatusState, maxHistory: number, maxRebuttal: number): Transition<CivicClaimStatusState>[] {
  const out: Transition<CivicClaimStatusState>[] = [];
  if (state.historyLen >= maxHistory) {
    return out;
  }
  if (state.rebuttalCycle >= maxRebuttal && state.status === 'CHALLENGED') {
    return out;
  }
  for (const to of legalTargets(state.status)) {
    const needsGate = GATE_REQUIRED.has(state.status);
    if (state.allowAiStatus && needsGate) {
      out.push({
        name: `AiProposal(${state.status}->${to})`,
        next: applyLegal(state, to, false),
      });
    }
    if (needsGate) {
      out.push({
        name: `GateDecision(${state.status}->${to})`,
        next: applyLegal(state, to, true),
      });
    } else {
      out.push({
        name: `NonGate(${state.status}->${to})`,
        next: applyLegal(state, to, false),
      });
    }
  }
  return out;
}

export function createCivicClaimStatusModel(bounds: FormalModelBounds, allowAiStatus = false): FormalModel<CivicClaimStatusState> {
  const maxHistory = Math.max(bounds.maxHeight ?? 4, 6);
  const maxRebuttal = Math.max(bounds.maxRound ?? 2, 2);
  return {
    modelId: 'CIVIC_CLAIM_STATUS',
    modelVersion: '1.0.0',
    bounds: { maxHeight: maxHistory, maxRound: maxRebuttal },
    init: () => ({
      status: 'PROPOSED',
      historyLen: 1,
      postIntake: false,
      rebuttalCycle: 0,
      lastChangeViaGate: false,
      allowAiStatus,
    }),
    next: (state) => buildNext(state, maxHistory, maxRebuttal),
    key: (state) =>
      `${state.status}|${state.historyLen}|${state.postIntake}|${state.rebuttalCycle}|${state.lastChangeViaGate}`,
    invariants: {
      INTAKE_BEFORE_GATE_WORKFLOW: (state) => state.postIntake || state.status === 'PROPOSED',
      ONLY_TABLE_TRANSITIONS: (state) => legalTargets(state.status).every((to) => isAllowedInTable(state.status, to)),
      TERMINAL_SUPERSEDED: (state) => state.status !== 'SUPERSEDED' || (FORMAL_CIVIC_CLAIM_TRANSITION_TABLE.SUPERSEDED ?? []).length === 0,
      HISTORY_APPEND_ONLY_I6: (state) => state.historyLen >= 1,
      REBUTTAL_CYCLE_BOUNDED_I7: (state) => state.rebuttalCycle <= maxRebuttal,
    },
    actionProperties: {
      NO_AI_GATE_CHANGE_I5: (before, action, after) =>
        !before.allowAiStatus || !action.startsWith('AiProposal') || before.status === after.status,
    },
  };
}

function isAllowedInTable(from: string, to: string): boolean {
  return (FORMAL_CIVIC_CLAIM_TRANSITION_TABLE[from] ?? []).includes(to);
}

export function createBrokenCivicClaimStatusModel(bounds: FormalModelBounds): FormalModel<CivicClaimStatusState> {
  return createCivicClaimStatusModel(bounds, true);
}