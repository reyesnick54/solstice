import type { UtcInstant } from '@solstice/domain';

import {
  HELIOS_H1_OPTION_INCOME_CAPSULE_ID,
  buildHeliosH1OptionIncomeStrategyCapsule,
} from './capsule/h1-option-income.ts';

export const HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_ID = 'str_helios_h1_option_income_v1' as const;
export const HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_VERSION = 'v1' as const;

export type H1OptionIncomeCapsuleObservation = {
  readonly capsuleId: string;
  readonly strategyId: typeof HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_ID;
  readonly version: typeof HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_VERSION;
  readonly frozen: boolean;
  readonly paperEligible: boolean;
  readonly liveEligible: false;
  readonly observedAt: UtcInstant;
};

export function observeH1OptionIncomeCapsuleQualification(input: {
  readonly observedAt: UtcInstant;
}): H1OptionIncomeCapsuleObservation {
  const capsule = buildHeliosH1OptionIncomeStrategyCapsule({
    createdAt: input.observedAt,
    createdBy: 'helios-h1-option-income-qualification',
    qualificationState: 'PAPER_ELIGIBLE',
  });
  return Object.freeze({
    capsuleId: capsule.strategyCapsuleId,
    strategyId: HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_ID,
    version: HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_VERSION,
    frozen: capsule.frozen,
    paperEligible: capsule.qualificationState === 'PAPER_ELIGIBLE',
    liveEligible: false,
    observedAt: input.observedAt,
  });
}

export function buildH1OptionIncomeReferenceCapsule(observedAt: UtcInstant) {
  return buildHeliosH1OptionIncomeStrategyCapsule({
    createdAt: observedAt,
    createdBy: 'helios-h1-option-income',
    qualificationState: 'PAPER_ELIGIBLE',
  });
}

export { HELIOS_H1_OPTION_INCOME_CAPSULE_ID };