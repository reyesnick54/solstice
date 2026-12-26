import type { FormalModel, Transition } from '../explore.ts';
import type { FormalModelBounds } from '../types.ts';

/**
 * ADR-0059 automated capability activation. The state is the deployment environment for one
 * capability; `active` is what the gate decides for it. Every environment transition is followed by
 * the gate's decision, so the explorer visits every combination of the inputs.
 *
 * The decision rule mirrors packages/config/src/automated-activation.ts; the config test
 * "matches the AUTOMATED_CAPABILITY_ACTIVATION model on every input combination" checks the real
 * implementation against the same rule.
 */
export type AutomatedActivationState = {
  readonly fundsClass: 'COMPANY_TREASURY' | 'CUSTOMER_FUNDS';
  readonly licensed: boolean;
  readonly requested: boolean;
  readonly operator: boolean;
  readonly killSwitch: boolean;
  readonly build: 'NONE' | 'BRANCH' | 'MAIN_SHORT_COMMIT' | 'MAIN';
  readonly preview: boolean;
  readonly active: boolean;
};

export function automatedActivationDecision(state: Omit<AutomatedActivationState, 'active'>): boolean {
  if (state.fundsClass === 'CUSTOMER_FUNDS' && !state.licensed) return false;
  if (!state.requested || !state.operator) return false;
  if (state.killSwitch) return false;
  return state.build === 'MAIN' && !state.preview;
}

function decide(state: AutomatedActivationState): AutomatedActivationState {
  return { ...state, active: automatedActivationDecision(state) };
}

const BUILDS: readonly AutomatedActivationState['build'][] = ['NONE', 'BRANCH', 'MAIN_SHORT_COMMIT', 'MAIN'];

export function createAutomatedCapabilityActivationModel(
  bounds: FormalModelBounds,
): FormalModel<AutomatedActivationState> {
  const maxHeight = Math.max(bounds.maxHeight ?? 8, 8);
  return {
    modelId: 'AUTOMATED_CAPABILITY_ACTIVATION',
    modelVersion: '1.0.0',
    bounds: { maxHeight, validators: 1 },
    init: () =>
      decide({
        fundsClass: 'COMPANY_TREASURY',
        licensed: false,
        requested: false,
        operator: false,
        killSwitch: false,
        build: 'NONE',
        preview: false,
        active: false,
      }),
    next: (state) => {
      const out: Transition<AutomatedActivationState>[] = [
        { name: 'ToggleFundsClass', next: decide({ ...state, fundsClass: state.fundsClass === 'COMPANY_TREASURY' ? 'CUSTOMER_FUNDS' : 'COMPANY_TREASURY' }) },
        { name: 'ToggleLicence', next: decide({ ...state, licensed: !state.licensed }) },
        { name: 'ToggleRequest', next: decide({ ...state, requested: !state.requested }) },
        { name: 'ToggleOperator', next: decide({ ...state, operator: !state.operator }) },
        { name: 'ToggleKillSwitch', next: decide({ ...state, killSwitch: !state.killSwitch }) },
        { name: 'TogglePreview', next: decide({ ...state, preview: !state.preview }) },
      ];
      for (const build of BUILDS) {
        if (build !== state.build) out.push({ name: `Build_${build}`, next: decide({ ...state, build }) });
      }
      return out;
    },
    key: (s) => `${s.fundsClass}|${s.licensed}|${s.requested}|${s.operator}|${s.killSwitch}|${s.build}|${s.preview}|${s.active}`,
    invariants: {
      ACTIVE_REQUIRES_RELEASE_BUILD: (s) => !s.active || (s.build === 'MAIN' && !s.preview),
      ACTIVE_REQUIRES_REQUEST_AND_OPERATOR: (s) => !s.active || (s.requested && s.operator),
      KILL_SWITCH_WINS: (s) => !s.active || !s.killSwitch,
      CUSTOMER_MONEY_NEEDS_LICENCE: (s) => !s.active || s.fundsClass === 'COMPANY_TREASURY' || s.licensed,
      // No hidden approval step: when every check passes, the capability is active.
      CHECKS_SUFFICE_WITHOUT_HUMAN_APPROVAL: (s) =>
        s.active ||
        !(
          s.requested &&
          s.operator &&
          !s.killSwitch &&
          s.build === 'MAIN' &&
          !s.preview &&
          (s.fundsClass === 'COMPANY_TREASURY' || s.licensed)
        ),
    },
  };
}
