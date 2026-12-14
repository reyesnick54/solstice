import type { CompiledEconomicMandate } from '../../../mandate/types.ts';
import type { MandateVersion } from '../../../ids.ts';

import { HELIOS_INVESTMENT_ENGINE_SCHEMA } from '../taxonomy.ts';
import type { HeliosInvestmentMandateExtension, OptionsMandateGateResult } from './types.ts';

export function evaluateOptionsMandateGate(input: {
  readonly economicMandate: CompiledEconomicMandate;
  readonly investmentMandate: HeliosInvestmentMandateExtension;
  readonly strategyId: string;
}): OptionsMandateGateResult {
  if (input.strategyId !== 'OPTION_INCOME') {
    return { permitted: true };
  }
  if (input.economicMandate.state !== 'ACTIVE') {
    return { permitted: false, reason: `mandate state ${input.economicMandate.state}` };
  }
  if (!input.investmentMandate.optionsTradingEnabled) {
    return { permitted: false, reason: 'options trading is off by default in the investment mandate' };
  }
  const approved = input.investmentMandate.approvedOptionsMandateVersion;
  if (!approved || approved !== input.economicMandate.version) {
    return { permitted: false, reason: 'options require an explicit approved mandate version' };
  }
  if (!input.investmentMandate.permittedStrategies.includes('OPTION_INCOME')) {
    return { permitted: false, reason: 'OPTION_INCOME strategy is not permitted' };
  }
  return { permitted: true };
}

export function requireApprovedOptionsMandateVersion(version: MandateVersion): HeliosInvestmentMandateExtension {
  return Object.freeze({
    schema: HELIOS_INVESTMENT_ENGINE_SCHEMA,
    optionsTradingEnabled: true,
    approvedOptionsMandateVersion: version,
    permittedStrategies: Object.freeze(['MULTI_ASSET_TREND', 'CASH_SWEEP', 'OPTION_INCOME']),
    maxOptionContractsPerOrder: '10',
  });
}