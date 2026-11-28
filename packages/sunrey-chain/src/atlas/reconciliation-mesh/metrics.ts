import type { FinancialDiscrepancy, ReconciliationRunReport } from './types.ts';

export type ReconciliationOperationalMetrics = {
  readonly schema: 'sunrey.atlas.reconciliation-metrics.v1';
  readonly institutionId: string;
  readonly asOf: string;
  readonly unresolvedExposureMinor: bigint;
  readonly openDiscrepancyCount: number;
  readonly materialDiscrepancyCount: number;
  readonly matchedCount: number;
  readonly breakCount: number;
  readonly lastRunId: string | null;
};

export function buildReconciliationOperationalMetrics(input: {
  readonly report: ReconciliationRunReport | null;
  readonly openDiscrepancies: readonly FinancialDiscrepancy[];
  readonly asOf: string;
}): ReconciliationOperationalMetrics {
  const institutionId = input.report?.institutionId ?? input.openDiscrepancies[0]?.institutionId ?? 'unknown';
  let unresolvedExposureMinor = 0n;
  let materialDiscrepancyCount = 0;
  for (const row of input.openDiscrepancies) {
    unresolvedExposureMinor += row.financialExposureMinor;
    if (row.severity === 'MATERIAL') {
      materialDiscrepancyCount += 1;
    }
  }
  const matchedCount = input.report?.matches.filter((m) => m.classification === 'MATCHED').length ?? 0;
  const breakCount =
    input.report?.matches.filter((m) => m.classification !== 'MATCHED' && m.classification !== 'PENDING_EXPECTED_SETTLEMENT')
      .length ?? 0;
  return Object.freeze({
    schema: 'sunrey.atlas.reconciliation-metrics.v1',
    institutionId,
    asOf: input.asOf,
    unresolvedExposureMinor,
    openDiscrepancyCount: input.openDiscrepancies.length,
    materialDiscrepancyCount,
    matchedCount,
    breakCount,
    lastRunId: input.report?.runId ?? null,
  });
}