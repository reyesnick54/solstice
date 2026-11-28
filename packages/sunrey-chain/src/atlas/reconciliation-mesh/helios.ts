import type { FinancialDiscrepancy, HeliosReconciliationInsight } from './types.ts';

export type HeliosReconciliationAnalysisPort = {
  readonly analyzeDiscrepancies: (input: {
    readonly institutionId: string;
    readonly discrepancies: readonly FinancialDiscrepancy[];
  }) => readonly HeliosReconciliationInsight[];
};

export function heliosAnalyzeReconciliationPatterns(input: {
  readonly institutionId: string;
  readonly discrepancies: readonly FinancialDiscrepancy[];
}): readonly HeliosReconciliationInsight[] {
  const insights: HeliosReconciliationInsight[] = [];
  const byClass = new Map<string, number>();
  for (const row of input.discrepancies) {
    byClass.set(row.classification, (byClass.get(row.classification) ?? 0) + 1);
  }
  for (const [classification, count] of byClass) {
    if (count < 2) {
      continue;
    }
    insights.push(
      Object.freeze({
        insightId: `helios:rec:${input.institutionId}:${classification}`,
        institutionId: input.institutionId,
        patternSummary: `${count} open ${classification} discrepancies`,
        suspectedCause:
          classification === 'MISSING_INTERNAL_RECORD'
            ? 'posting lag or dropped ledger journal'
            : classification === 'DUPLICATE_RECORD'
              ? 'duplicate provider webhook delivery'
              : 'cross-source timing or reference drift',
        recommendedResolution: 'investigate_source_watermarks_before_correction',
        mayApproveAccountingCorrection: false,
        relatedDiscrepancyIds: Object.freeze(
          input.discrepancies.filter((d) => d.classification === classification).map((d) => d.discrepancyId),
        ),
      }),
    );
  }
  return Object.freeze(insights);
}