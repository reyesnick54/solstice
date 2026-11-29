import type { ExternalFundingRecord } from './types.ts';
import { listActiveRiskSignals } from './risk-monitor.ts';

export type ExternalSettlementDashboardSnapshot = {
  readonly fundingsOpen: number;
  readonly fundingsCredited: number;
  readonly fundingsRejected: number;
  readonly fundingsReconciled: number;
  readonly duplicateCreditPreventions: number;
  readonly activeRiskSignals: number;
  readonly providerOutages: number;
  readonly eligibleFiatAwaitingLedger: number;
};

export function snapshotExternalSettlementDashboard(input: {
  readonly records: readonly ExternalFundingRecord[];
  readonly duplicateCreditPreventions: number;
  readonly providerOutages: number;
}): ExternalSettlementDashboardSnapshot {
  let open = 0;
  let credited = 0;
  let rejected = 0;
  let reconciled = 0;
  let awaitingLedger = 0;
  for (const row of input.records) {
    if (row.lifecycleStage === 'REJECTED' || row.lifecycleStage === 'EXCEPTION') {
      rejected += 1;
    } else if (row.lifecycleStage === 'RECONCILED') {
      reconciled += 1;
    } else if (row.lifecycleStage === 'CREDITED') {
      credited += 1;
    } else if (row.lifecycleStage === 'LEDGER_POSTING_AUTHORIZED') {
      awaitingLedger += 1;
    } else if (
      row.lifecycleStage !== 'REFUNDED' &&
      row.lifecycleStage !== 'REFUND_PENDING'
    ) {
      open += 1;
    }
  }
  return Object.freeze({
    fundingsOpen: open,
    fundingsCredited: credited,
    fundingsRejected: rejected,
    fundingsReconciled: reconciled,
    duplicateCreditPreventions: input.duplicateCreditPreventions,
    activeRiskSignals: listActiveRiskSignals().length,
    providerOutages: input.providerOutages,
    eligibleFiatAwaitingLedger: awaitingLedger,
  });
}