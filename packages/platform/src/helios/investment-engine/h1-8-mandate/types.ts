import type { MandateVersion } from '../../../ids.ts';

import { HELIOS_INVESTMENT_ENGINE_SCHEMA } from '../taxonomy.ts';

/** H1.8 — investment mandate extension carried beside the economic mandate binding. */
export type HeliosInvestmentMandateExtension = {
  readonly schema: typeof HELIOS_INVESTMENT_ENGINE_SCHEMA;
  readonly optionsTradingEnabled: boolean;
  readonly approvedOptionsMandateVersion: MandateVersion | null;
  readonly permittedStrategies: readonly string[];
  readonly maxOptionContractsPerOrder: string;
};

export const HELIOS_H1_DEFAULT_INVESTMENT_MANDATE: HeliosInvestmentMandateExtension = Object.freeze({
  schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
  optionsTradingEnabled: false,
  approvedOptionsMandateVersion: null,
  permittedStrategies: Object.freeze(['MULTI_ASSET_TREND', 'CASH_SWEEP']),
  maxOptionContractsPerOrder: '10',
});

export function investmentMandateWithOptionsApproved(input: {
  readonly base: HeliosInvestmentMandateExtension;
  readonly mandateVersion: MandateVersion;
  readonly includeOptionIncome: boolean;
}): HeliosInvestmentMandateExtension {
  if (!input.includeOptionIncome) {
    return input.base;
  }
  const strategies = new Set(input.base.permittedStrategies);
  strategies.add('OPTION_INCOME');
  return Object.freeze({
    ...input.base,
    optionsTradingEnabled: true,
    approvedOptionsMandateVersion: input.mandateVersion,
    permittedStrategies: Object.freeze([...strategies]),
  });
}

export type OptionsMandateGateResult =
  | { readonly permitted: true }
  | { readonly permitted: false; readonly reason: string };