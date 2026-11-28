/**
 * Reconciliation mesh across simulated institutions (non-authoritative).
 */

import type { InstitutionAccountRef } from '../types.ts';

export type ReconciliationLeg = {
  readonly institutionId: string;
  readonly accountRef: InstitutionAccountRef;
  readonly ledgerMinorUnits: bigint;
  readonly providerMinorUnits: bigint;
  readonly currency: string;
};

export type ReconciliationMeshReport = {
  readonly reportId: string;
  readonly generatedAt: string;
  readonly correlationId: string;
  readonly legs: readonly ReconciliationLeg[];
  readonly matched: boolean;
  readonly discrepancyMinorUnits: bigint;
  readonly unresolvedCount: number;
};

export function reconcileInstitutionalLegs(
  reportId: string,
  correlationId: string,
  generatedAt: string,
  legs: readonly ReconciliationLeg[],
): ReconciliationMeshReport {
  let discrepancyMinorUnits = 0n;
  let unresolvedCount = 0;
  for (const leg of legs) {
    const delta = leg.ledgerMinorUnits - leg.providerMinorUnits;
    if (delta !== 0n) {
      discrepancyMinorUnits += delta < 0n ? -delta : delta;
      unresolvedCount += 1;
    }
  }
  return Object.freeze({
    reportId,
    generatedAt,
    correlationId,
    legs: Object.freeze([...legs]),
    matched: unresolvedCount === 0,
    discrepancyMinorUnits,
    unresolvedCount,
  });
}