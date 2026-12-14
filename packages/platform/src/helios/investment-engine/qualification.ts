import { existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  HELIOS_H1_OPTION_INCOME_BLOCKED,
  HELIOS_H1_OPTION_INCOME_QUALIFIED,
} from './taxonomy.ts';

export function evaluateHeliosH1OptionIncomeQualification(root: string): {
  readonly marker: typeof HELIOS_H1_OPTION_INCOME_QUALIFIED | typeof HELIOS_H1_OPTION_INCOME_BLOCKED;
  readonly blockers: readonly string[];
} {
  const blockers: string[] = [];
  const required = [
    'packages/platform/src/helios/investment-engine/h1-1-alpaca/adapter.ts',
    'packages/platform/src/helios/investment-engine/h1-6-strategies/option-income.ts',
    'packages/platform/src/helios/investment-engine/h1-8-mandate/options-gate.ts',
    'packages/strategy-lab/src/capsule/h1-option-income.ts',
    'tests/helios-h1-option-income.test.ts',
  ];
  for (const rel of required) {
    if (!existsSync(join(root, rel))) {
      blockers.push(`${rel} missing`);
    }
  }
  if (blockers.length > 0) {
    return { marker: HELIOS_H1_OPTION_INCOME_BLOCKED, blockers: Object.freeze(blockers) };
  }
  return { marker: HELIOS_H1_OPTION_INCOME_QUALIFIED, blockers: Object.freeze([]) };
}