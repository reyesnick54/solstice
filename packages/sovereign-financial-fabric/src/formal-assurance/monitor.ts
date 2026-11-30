import type { Sff3CounterexampleReport } from './types.ts';
import { formatCounterexample } from './counterexample.ts';

export type InvariantViolationEvent = {
  readonly occurredAtUtc: string;
  readonly severity: 'SAFETY';
  readonly counterexample: Sff3CounterexampleReport;
  readonly response: 'HALT_ORCHESTRATION' | 'AUDIT_ONLY';
  readonly accountingMutated: false;
};

export type Sff3RuntimeInvariantMonitor = {
  readonly violations: readonly InvariantViolationEvent[];
  recordViolation: (occurredAtUtc: string, counterexample: Sff3CounterexampleReport) => InvariantViolationEvent;
};

export function createSff3RuntimeInvariantMonitor(): Sff3RuntimeInvariantMonitor {
  const violations: InvariantViolationEvent[] = [];
  return {
    get violations() {
      return violations;
    },
    recordViolation(occurredAtUtc, counterexample) {
      const event: InvariantViolationEvent = {
        occurredAtUtc,
        severity: 'SAFETY',
        counterexample,
        response: 'HALT_ORCHESTRATION',
        accountingMutated: false,
      };
      violations.push(event);
      const payload = formatCounterexample(counterexample);
      if (typeof process !== 'undefined' && process.env.NODE_ENV !== 'test' && !process.env.SFF3_SUPPRESS_MONITOR_LOG) {
        console.error(`[SFF3 invariant violation] ${payload}`);
      }
      return event;
    },
  };
}