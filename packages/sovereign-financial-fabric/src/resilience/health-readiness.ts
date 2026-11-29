export type HealthSignal = {
  readonly signalId: string;
  readonly processUp: boolean;
  readonly financialCapabilityReady: boolean;
  readonly notes: string;
};

export type FinancialReadinessReport = {
  readonly signals: readonly HealthSignal[];
  readonly platformProcessOnlyMisleading: boolean;
  readonly financiallyCapable: boolean;
};

export function evaluateFinancialReadiness(input: {
  readonly postgresHealthy: boolean;
  readonly migrationsCurrent: boolean;
  readonly kernelReachable: boolean;
  readonly persistenceRequired: boolean;
  readonly processListening: boolean;
}): FinancialReadinessReport {
  const persistenceOk = !input.persistenceRequired || (input.postgresHealthy && input.migrationsCurrent);
  const financiallyCapable = persistenceOk && input.kernelReachable;

  const signals: HealthSignal[] = [
    Object.freeze({
      signalId: 'api_process',
      processUp: input.processListening,
      financialCapabilityReady: false,
      notes: 'HTTP listener alone does not imply ledger readiness',
    }),
    Object.freeze({
      signalId: 'postgres',
      processUp: input.postgresHealthy,
      financialCapabilityReady: persistenceOk,
      notes: 'Schema head must match deployment marker',
    }),
    Object.freeze({
      signalId: 'compliance_kernel',
      processUp: input.kernelReachable,
      financialCapabilityReady: financiallyCapable,
      notes: 'Kernel gating required for mutations',
    }),
  ];

  return Object.freeze({
    signals: Object.freeze(signals),
    platformProcessOnlyMisleading: input.processListening && !financiallyCapable,
    financiallyCapable,
  });
}