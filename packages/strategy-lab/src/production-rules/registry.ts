import type { UtcInstant } from '@solstice/domain';

import type { StrategyCapsuleService } from '../capsule/service.ts';
import type { StrategyCapsuleRecord } from '../capsule/types.ts';
import { buildAllProductionRuleCapsules } from './capsules.ts';
import { sealFrozenParameterRecord } from './parameters.ts';
import { HELIOS_PR_RULE_IDS, type HeliosProductionRuleId } from './taxonomy.ts';

export type ProductionRuleRegistrySnapshot = {
  readonly capsules: readonly StrategyCapsuleRecord[];
  readonly parameterSeals: Readonly<Record<HeliosProductionRuleId, string>>;
  readonly registeredAt: UtcInstant;
};

export function registerProductionRuleCapsules(input: {
  readonly capsuleService: StrategyCapsuleService;
  readonly createdAt: UtcInstant;
  readonly createdBy: string;
}): ProductionRuleRegistrySnapshot {
  const capsules = buildAllProductionRuleCapsules(input.createdAt, input.createdBy);
  const parameterSeals: Partial<Record<HeliosProductionRuleId, string>> = {};

  for (const capsule of capsules) {
    input.capsuleService.registerPrebuilt(capsule);
    const ruleId = capsule.material.modelDependencies.deterministicRuleId as HeliosProductionRuleId;
    parameterSeals[ruleId] = sealFrozenParameterRecord({
      strategyId: ruleId,
      effectiveFrom: input.createdAt,
    }).fingerprint;
  }

  const sealed: Record<HeliosProductionRuleId, string> = {} as Record<HeliosProductionRuleId, string>;
  for (const id of HELIOS_PR_RULE_IDS) {
    sealed[id] = parameterSeals[id] ?? sealFrozenParameterRecord({ strategyId: id, effectiveFrom: input.createdAt }).fingerprint;
  }

  return Object.freeze({
    capsules,
    parameterSeals: Object.freeze(sealed),
    registeredAt: input.createdAt,
  });
}