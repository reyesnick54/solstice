import type { ModelCheckResult, Sff3CounterexampleReport } from './types.ts';

export function counterexampleFromModelFailure(
  invariantId: string,
  modelResult: ModelCheckResult,
  implementationRef: string,
): Sff3CounterexampleReport {
  const failed = modelResult.properties.find((row) => row.result === 'COUNTEREXAMPLE_FOUND');
  const trace = failed?.counterexampleRef ?? modelResult.counterexampleRef ?? 'unknown';
  const parts = trace.split(':');
  return {
    invariantId,
    initialState: 'model init()',
    inputSequence: parts.length > 2 ? parts.slice(1) : [],
    violatingTransition: parts[1] ?? 'unknown',
    expectedProperty: failed?.property ?? 'invariant',
    actualOutcome: modelResult.result,
    implementationRef,
    reproduction: `node scripts/sff3-formal-assurance-check.mjs --model ${modelResult.modelId}`,
  };
}

export function formatCounterexample(report: Sff3CounterexampleReport): string {
  return [
    `invariant=${report.invariantId}`,
    `initial=${report.initialState}`,
    `sequence=${report.inputSequence.join('>')}`,
    `transition=${report.violatingTransition}`,
    `expected=${report.expectedProperty}`,
    `actual=${report.actualOutcome}`,
    `impl=${report.implementationRef}`,
    `repro=${report.reproduction}`,
  ].join('\n');
}