/**
 * Conditional Settlement Engine — eligibility, delays, and finality (simulation).
 */

import { sha256Hex } from '../../../../security/src/hash.ts';

export const SETTLEMENT_FINALITY_MODELS = [
  'INSTANT_SIM',
  'INSTITUTION_LED',
  'BILATERAL_CONFIRMATION',
] as const;
export type SettlementFinalityModel = (typeof SETTLEMENT_FINALITY_MODELS)[number];

export type SettlementOption = {
  readonly optionId: string;
  readonly providerId: string;
  readonly rail: string;
  readonly sourceCurrency: string;
  readonly targetCurrency: string;
  readonly finalityModel: SettlementFinalityModel;
  readonly expectedDelayMs: number;
  readonly feeMinorUnits: bigint;
  readonly eligible: boolean;
  readonly ineligibilityReason?: string;
};

export type ConditionalSettlementRequest = {
  readonly settlementId: string;
  readonly institutionId: string;
  readonly amountMinorUnits: bigint;
  readonly sourceCurrency: string;
  readonly targetCurrency: string;
  readonly policyAllowsFx: boolean;
  readonly spendabilityApproved: boolean;
  readonly finalityModel: SettlementFinalityModel;
};

export function compareSettlementOptions(options: readonly SettlementOption[]): readonly SettlementOption[] {
  return Object.freeze(
    [...options].sort((left, right) => {
      if (left.eligible !== right.eligible) {
        return left.eligible ? -1 : 1;
      }
      if (left.expectedDelayMs !== right.expectedDelayMs) {
        return left.expectedDelayMs - right.expectedDelayMs;
      }
      if (left.feeMinorUnits !== right.feeMinorUnits) {
        return left.feeMinorUnits < right.feeMinorUnits ? -1 : 1;
      }
      return left.optionId.localeCompare(right.optionId);
    }),
  );
}

export function buildSettlementOptions(input: ConditionalSettlementRequest): readonly SettlementOption[] {
  const crossCurrency = input.sourceCurrency !== input.targetCurrency;
  const options: SettlementOption[] = [];
  const add = (
    partial: Omit<SettlementOption, 'eligible' | 'ineligibilityReason'> & {
      readonly eligible: boolean;
      readonly ineligibilityReason?: string;
    },
  ): void => {
    const { ineligibilityReason, ...rest } = partial;
    options.push(
      Object.freeze(
        ineligibilityReason === undefined
          ? { ...rest, eligible: partial.eligible }
          : { ...rest, eligible: partial.eligible, ineligibilityReason },
      ),
    );
  };

  const delayForModel = (model: SettlementFinalityModel): number => {
    switch (model) {
      case 'INSTANT_SIM':
        return 0;
      case 'INSTITUTION_LED':
        return 86_400_000;
      case 'BILATERAL_CONFIRMATION':
        return 172_800_000;
      default:
        return 86_400_000;
    }
  };

  add({
    optionId: `opt:${input.settlementId}:internal`,
    providerId: 'sim-provider-internal-book',
    rail: 'INTERNAL_BOOK',
    sourceCurrency: input.sourceCurrency,
    targetCurrency: input.targetCurrency,
    finalityModel: 'INSTANT_SIM',
    expectedDelayMs: 0,
    feeMinorUnits: 0n,
    eligible: !crossCurrency && input.spendabilityApproved,
    ...(crossCurrency ? { ineligibilityReason: 'CROSS_CURRENCY_REQUIRES_FX_RAIL' } : {}),
  });

  add({
    optionId: `opt:${input.settlementId}:fx-bridge`,
    providerId: 'sim-provider-fx-bridge',
    rail: 'FX_BRIDGE_SIM',
    sourceCurrency: input.sourceCurrency,
    targetCurrency: input.targetCurrency,
    finalityModel: input.finalityModel,
    expectedDelayMs: delayForModel(input.finalityModel),
    feeMinorUnits: crossCurrency ? 1500n : 0n,
    eligible: crossCurrency && input.policyAllowsFx && input.spendabilityApproved,
    ...(!input.policyAllowsFx ? { ineligibilityReason: 'POLICY_BLOCKS_FX' } : {}),
  });

  add({
    optionId: `opt:${input.settlementId}:swift`,
    providerId: 'sim-provider-swift',
    rail: 'SWIFT_GPI_SIM',
    sourceCurrency: input.sourceCurrency,
    targetCurrency: input.targetCurrency,
    finalityModel: 'BILATERAL_CONFIRMATION',
    expectedDelayMs: delayForModel('BILATERAL_CONFIRMATION'),
    feeMinorUnits: 2500n,
    eligible: input.spendabilityApproved,
  });

  return Object.freeze(options);
}

export function settlementCapsuleCommitmentId(settlementId: string, selectedOptionId: string): string {
  return sha256Hex(`SFF_SETTLEMENT_CAPSULE_V1:${settlementId}:${selectedOptionId}`).slice(0, 32);
}