import { err, ok, type Result } from '../../../domain/src/result.ts';

export type HeliosAiDailyBudgetConfig = {
  readonly capMicros: bigint;
};

export function resolveHeliosAiDailyBudgetCapMicros(env: NodeJS.ProcessEnv = process.env): HeliosAiDailyBudgetConfig | null {
  const raw = env.SUNREY_AI_DAILY_BUDGET_MICROS?.trim();
  if (!raw || !/^-?\d+$/.test(raw)) {
    return null;
  }
  const cap = BigInt(raw);
  if (cap < 0n) {
    return null;
  }
  return Object.freeze({ capMicros: cap });
}

export class HeliosAiDailyBudgetLedger {
  private spentMicros = 0n;
  private readonly capMicros: bigint | null;

  constructor(config: HeliosAiDailyBudgetConfig | null) {
    this.capMicros = config?.capMicros ?? null;
  }

  wouldExceed(additionalMicros: bigint): boolean {
    if (this.capMicros === null) {
      return false;
    }
    return this.spentMicros + additionalMicros > this.capMicros;
  }

  recordSpend(micros: bigint): Result<bigint, 'DAILY_BUDGET_EXHAUSTED'> {
    if (this.capMicros !== null && this.spentMicros + micros > this.capMicros) {
      return err('DAILY_BUDGET_EXHAUSTED');
    }
    this.spentMicros += micros;
    return ok(this.spentMicros);
  }

  spent(): bigint {
    return this.spentMicros;
  }

  cap(): bigint | null {
    return this.capMicros;
  }
}