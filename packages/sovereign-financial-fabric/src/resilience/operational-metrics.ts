export type ResilienceOperationalMetrics = {
  readonly recoveryDurationMs: number;
  readonly failedWorkflowCount: number;
  readonly recoveredWorkflowCount: number;
  readonly duplicateFinancialEffects: number;
  readonly lostCommittedRecords: number;
  readonly unresolvedFinancialExposureMinor: bigint;
  readonly providerRecoverySeconds: number | null;
  readonly relayAvailabilityRatio: number;
  readonly eventProcessingLagMs: number;
  readonly backupRestorationSuccess: boolean;
};

export function emptyResilienceMetrics(): ResilienceOperationalMetrics {
  return Object.freeze({
    recoveryDurationMs: 0,
    failedWorkflowCount: 0,
    recoveredWorkflowCount: 0,
    duplicateFinancialEffects: 0,
    lostCommittedRecords: 0,
    unresolvedFinancialExposureMinor: 0n,
    providerRecoverySeconds: null,
    relayAvailabilityRatio: 1,
    eventProcessingLagMs: 0,
    backupRestorationSuccess: false,
  });
}

export function mergeResilienceMetrics(
  base: ResilienceOperationalMetrics,
  patch: Partial<ResilienceOperationalMetrics>,
): ResilienceOperationalMetrics {
  return Object.freeze({ ...base, ...patch });
}

export function resilienceMetricsPassGate(metrics: ResilienceOperationalMetrics): boolean {
  return (
    metrics.duplicateFinancialEffects === 0 &&
    metrics.lostCommittedRecords === 0 &&
    metrics.unresolvedFinancialExposureMinor === 0n
  );
}