import type { SettlementExceptionStore } from './store.ts';
import type { AtlasSettlementEmergencyControls } from './emergency.ts';
import type { OpsConsoleSnapshot } from './types.ts';
import { refreshRecommendation } from './workflow.ts';

export async function buildOpsConsoleSnapshot(
  store: SettlementExceptionStore,
  emergency: AtlasSettlementEmergencyControls,
  now: string,
): Promise<OpsConsoleSnapshot> {
  const unresolved = await store.listUnresolved();
  const exposureByCurrency: Record<string, bigint> = {};
  let oldestMs = Number.POSITIVE_INFINITY;

  for (const row of unresolved) {
    if (Date.parse(row.createdAt) < oldestMs) {
      oldestMs = Date.parse(row.createdAt);
    }
    for (const exp of row.financialExposure) {
      exposureByCurrency[exp.currency] = (exposureByCurrency[exp.currency] ?? 0n) + BigInt(exp.amountMinor);
    }
  }

  const exposureSerialized = Object.freeze(
    Object.fromEntries(Object.entries(exposureByCurrency).map(([currency, amount]) => [currency, amount.toString()])),
  );

  const providers = new Set(unresolved.map((row) => row.settlementInstruction.providerId));
  const recommendedActions = Object.freeze(
    Object.fromEntries(unresolved.map((row) => [row.exceptionId, refreshRecommendation(row)])),
  );
  const approvalRequirements = Object.freeze(
    Object.fromEntries(unresolved.map((row) => [row.exceptionId, row.requiredApprovals])),
  );

  return Object.freeze({
    generatedAt: now,
    unresolvedCount: unresolved.length,
    exposureByCurrency: exposureSerialized,
    oldestUnresolvedAgeSeconds:
      oldestMs === Number.POSITIVE_INFINITY ? 0 : Math.max(0, Math.floor((Date.parse(now) - oldestMs) / 1000)),
    affectedProviders: Object.freeze([...providers]),
    exceptions: unresolved,
    recommendedActions,
    approvalRequirements,
    activePauses: emergency.listActive(),
  });
}