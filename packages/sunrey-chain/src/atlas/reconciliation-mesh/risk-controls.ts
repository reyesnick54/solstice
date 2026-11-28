import type { UtcInstant } from '../../../../domain/src/time.ts';

import type { DiscrepancySeverity } from './taxonomy.ts';
import type { FinancialDiscrepancy, InstitutionalSettlementSuspension } from './types.ts';

export type InstitutionalRiskEnginePort = {
  readonly proposeRestriction: (input: {
    readonly institutionId: string;
    readonly discrepancyId: string;
    readonly exposureMinor: bigint;
    readonly currency: string;
    readonly severity: DiscrepancySeverity;
  }) => { readonly accepted: boolean; readonly restrictionRef: string | null };
};

export type TargetedSuspensionStore = {
  readonly put: (row: InstitutionalSettlementSuspension) => void;
  readonly listByInstitution: (institutionId: string) => readonly InstitutionalSettlementSuspension[];
  readonly isSuspended: (institutionId: string, scopeRef: string) => boolean;
};

export class InMemoryTargetedSuspensionStore implements TargetedSuspensionStore {
  readonly #rows = new Map<string, InstitutionalSettlementSuspension>();

  put(row: InstitutionalSettlementSuspension): void {
    this.#rows.set(row.suspensionId, row);
  }

  listByInstitution(institutionId: string): readonly InstitutionalSettlementSuspension[] {
    return Object.freeze([...this.#rows.values()].filter((row) => row.institutionId === institutionId));
  }

  isSuspended(institutionId: string, scopeRef: string): boolean {
    return [...this.#rows.values()].some(
      (row) => row.institutionId === institutionId && row.scopeRef === scopeRef,
    );
  }
}

export function proposeMaterialDiscrepancySuspension(input: {
  readonly discrepancy: FinancialDiscrepancy;
  readonly scope: 'SETTLEMENT_ROUTE' | 'ACCOUNT' | 'CURRENCY_CORRIDOR';
  readonly scopeRef: string;
  readonly now: UtcInstant;
  readonly risk: InstitutionalRiskEnginePort;
}): InstitutionalSettlementSuspension | null {
  if (input.discrepancy.severity !== 'MATERIAL') {
    return null;
  }
  const risk = input.risk.proposeRestriction({
    institutionId: input.discrepancy.institutionId,
    discrepancyId: input.discrepancy.discrepancyId,
    exposureMinor: input.discrepancy.financialExposureMinor,
    currency: input.discrepancy.currency,
    severity: input.discrepancy.severity,
  });
  if (!risk.accepted) {
    return null;
  }
  return Object.freeze({
    suspensionId: `susp:${input.discrepancy.discrepancyId}:${input.scopeRef}`,
    institutionId: input.discrepancy.institutionId,
    scope: input.scope,
    scopeRef: input.scopeRef,
    reason: `material_discrepancy:${input.discrepancy.classification}`,
    discrepancyId: input.discrepancy.discrepancyId,
    suspendedAt: input.now,
    liftsUnrelatedServices: false,
  });
}