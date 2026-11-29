import type { OperationalRecoveryDashboard } from './types.ts';
import type { PrismInfrastructureStore } from './store.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';

export type DashboardInputs = {
  readonly unresolvedTransactionCount: number;
  readonly customersAffectedCount: number;
  readonly exposureByCurrency: Readonly<Record<string, string>>;
  readonly providerHealthSummary: Readonly<Record<string, 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE'>>;
  readonly pendingRefundsCount: number;
  readonly settlementDiscrepancyCount: number;
  readonly generatedAt: UtcInstant;
};

export async function buildOperationalRecoveryDashboard(
  store: PrismInfrastructureStore,
  input: DashboardInputs,
): Promise<OperationalRecoveryDashboard> {
  const recoveries = await store.listRecoveries();
  const approvalsRequiredCount = recoveries.filter(
    (row) => row.state === 'PENDING_APPROVAL' || !row.approvalSatisfied,
  ).length;
  return Object.freeze({
    unresolvedTransactionCount: input.unresolvedTransactionCount,
    customersAffectedCount: input.customersAffectedCount,
    exposureByCurrency: Object.freeze({ ...input.exposureByCurrency }),
    providerHealthSummary: Object.freeze({ ...input.providerHealthSummary }),
    pendingRefundsCount: input.pendingRefundsCount,
    settlementDiscrepancyCount: input.settlementDiscrepancyCount,
    recoveryActions: Object.freeze([...recoveries]),
    approvalsRequiredCount,
    generatedAt: input.generatedAt,
  });
}