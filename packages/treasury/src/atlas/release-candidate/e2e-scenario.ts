/**
 * End-to-end ATLAS treasury cross-currency demonstration (simulation).
 */

import { SIM_BANK_WEST_ID } from '../../../../sunrey-chain/src/atlas/simulator/fixtures.ts';
import {
  createAtlasReleaseCandidateRuntime,
  persistRuntimeSnapshot,
  restoreRuntimeSnapshot,
  runCrossCurrencyTreasurySettlement,
  type AtlasReleaseCandidateRuntime,
} from './orchestrator.ts';

export type AtlasE2eDemonstrationReport = {
  readonly ok: boolean;
  readonly settlementId: string | null;
  readonly certificateDigest: string | null;
  readonly persistenceRoundTrip: boolean;
  readonly metricsSnapshot: ReturnType<AtlasReleaseCandidateRuntime['metrics']['snapshot']>;
};

export async function runAtlasE2eTreasuryDemonstration(): Promise<AtlasE2eDemonstrationReport> {
  const runtime = createAtlasReleaseCandidateRuntime();
  const correlationId = 'atlas-e2e-treasury-001';
  const result = await runCrossCurrencyTreasurySettlement(runtime, {
    correlationId,
    agentInstruction: Object.freeze({
      agentId: 'agent:helios-west-treasury',
      institutionId: SIM_BANK_WEST_ID,
      mandateRef: 'mandate:west-treasury-v1',
      amountMinorUnits: 50_000n,
      economicActionType: 'AGENT_INITIATED_PAYMENT',
    }),
    accountId: 'acct-west-eur',
    sourceCurrency: 'EUR',
    targetCurrency: 'USD',
    amountMinorUnits: 50_000n,
    counterpartyRef: 'cp:vendor_global_supplies',
    finalityModel: 'INSTANT_SIM',
  });

  const snapshot = persistRuntimeSnapshot(runtime);
  const balancesBefore = snapshot.accountBalances.find(
    (row) => row.institutionId === SIM_BANK_WEST_ID && row.accountId === 'acct-west-eur',
  )?.ledgerMinorUnits;
  restoreRuntimeSnapshot(runtime, snapshot);
  const balancesAfter = persistRuntimeSnapshot(runtime).accountBalances.find(
    (row) => row.institutionId === SIM_BANK_WEST_ID && row.accountId === 'acct-west-eur',
  )?.ledgerMinorUnits;

  return Object.freeze({
    ok: result.ok,
    settlementId: result.settlementId,
    certificateDigest: result.certificateDigest,
    persistenceRoundTrip: balancesBefore === balancesAfter,
    metricsSnapshot: runtime.metrics.snapshot(),
  });
}