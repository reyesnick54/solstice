import { exploreModel, requireVerified, type FormalModel, type Transition } from '../explore.ts';
import type { ModelCheckResult } from '../types.ts';

/** Mirror of `src/testimony/flags.ts` — assurance must not import `src/testimony/` (P10.1 boundary). */
export const MODEL_TESTIMONY_VAULT_ENABLED = false as const;
export const MODEL_TESTIMONY_VAULT_PUBLICATION_ENABLED = false as const;
export const MODEL_TESTIMONY_VAULT_SIMULATION_ONLY = true as const;

export type TestimonyPostureState = {
  readonly intakeAttempted: boolean;
  readonly intakeAccepted: boolean;
  readonly step: number;
};

const BOUNDS = { maxStates: 64, maxDepth: 3 } as const;

export const testimonyPostureModel: FormalModel<TestimonyPostureState> = {
  modelId: 'CIP_TESTIMONY_VAULT_POSTURE',
  modelVersion: '1.0.0',
  bounds: BOUNDS,
  init: () => ({ intakeAttempted: false, intakeAccepted: false, step: 0 }),
  key: (s) => `${s.intakeAttempted}:${s.intakeAccepted}:${s.step}`,
  invariants: {
    VAULT_SWITCHED_OFF: () => !MODEL_TESTIMONY_VAULT_ENABLED,
    PUBLICATION_OFF: () => !MODEL_TESTIMONY_VAULT_PUBLICATION_ENABLED,
    SIMULATION_ONLY: () => MODEL_TESTIMONY_VAULT_SIMULATION_ONLY,
    NO_ACCEPT_WHILE_DISABLED: (s) => !s.intakeAccepted,
  },
  actionProperties: {
    INTAKE_REFUSED: (_before, action, after) => {
      if (action !== 'attempt_intake') {
        return true;
      }
      return after.intakeAccepted === false;
    },
  },
  next: (state) => {
    if (state.step >= BOUNDS.maxDepth || state.intakeAttempted) {
      return [];
    }
    return [
      {
        name: 'attempt_intake',
        next: {
          intakeAttempted: true,
          intakeAccepted: false,
          step: state.step + 1,
        },
      },
    ];
  },
};

export function modelCheckVaultPostureOff(): ModelCheckResult {
  const result = exploreModel(testimonyPostureModel);
  requireVerified(result);
  return result;
}