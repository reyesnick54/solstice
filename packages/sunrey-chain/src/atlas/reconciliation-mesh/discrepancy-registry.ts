import type { UtcInstant } from '../../../../domain/src/time.ts';

import { classifyDiscrepancySeverity } from './severity.ts';
import type { ReconciliationClassification, ReconciliationSourceSystem } from './taxonomy.ts';
import type {
  DiscrepancyResolutionEvent,
  FinancialDiscrepancy,
  ReconciliationMatchResult,
} from './types.ts';

export type DiscrepancyRegistryStore = {
  readonly upsert: (row: FinancialDiscrepancy) => void;
  readonly get: (discrepancyId: string) => FinancialDiscrepancy | null;
  readonly listByInstitution: (institutionId: string) => readonly FinancialDiscrepancy[];
  readonly listOpen: () => readonly FinancialDiscrepancy[];
};

export class InMemoryDiscrepancyRegistry implements DiscrepancyRegistryStore {
  readonly #rows = new Map<string, FinancialDiscrepancy>();

  upsert(row: FinancialDiscrepancy): void {
    this.#rows.set(row.discrepancyId, row);
  }

  get(discrepancyId: string): FinancialDiscrepancy | null {
    return this.#rows.get(discrepancyId) ?? null;
  }

  listByInstitution(institutionId: string): readonly FinancialDiscrepancy[] {
    return Object.freeze([...this.#rows.values()].filter((row) => row.institutionId === institutionId));
  }

  listOpen(): readonly FinancialDiscrepancy[] {
    return Object.freeze(
      [...this.#rows.values()].filter((row) => row.resolutionStatus !== 'RESOLVED'),
    );
  }
}

export function discrepancyIdForMatch(match: ReconciliationMatchResult, institutionId: string): string {
  return `disc:${institutionId}:${match.matchId}`;
}

export function registerMatchAsDiscrepancy(input: {
  readonly match: ReconciliationMatchResult;
  readonly institutionId: string;
  readonly materialityThresholdMinor: bigint;
  readonly sourceSystems: readonly ReconciliationSourceSystem[];
  readonly transactionReferences: readonly string[];
  readonly evidenceRefs: readonly string[];
  readonly discoveredAt: UtcInstant;
  readonly existing: FinancialDiscrepancy | null;
}): FinancialDiscrepancy | null {
  const classification = input.match.classification;
  if (classification === 'MATCHED' || classification === 'PENDING_EXPECTED_SETTLEMENT') {
    return input.existing;
  }

  const severity = classifyDiscrepancySeverity({
    classification: classification as ReconciliationClassification,
    exposureMinor: input.match.exposureMinor,
    materialityThresholdMinor: input.materialityThresholdMinor,
    currency: input.match.currency,
  });

  const discrepancyId = discrepancyIdForMatch(input.match, input.institutionId);
  const history: DiscrepancyResolutionEvent[] = input.existing
    ? [...input.existing.resolutionHistory]
    : [
        Object.freeze({
          at: input.discoveredAt,
          actorId: 'atlas:reconciliation-mesh',
          status: 'OPEN',
          note: `discovered:${classification}`,
          evidenceRef: input.evidenceRefs[0] ?? null,
        }),
      ];

  const row: FinancialDiscrepancy = {
    discrepancyId,
    institutionId: input.institutionId,
    sourceSystems: Object.freeze([...input.sourceSystems]),
    financialExposureMinor: input.match.exposureMinor,
    currency: input.match.currency,
    transactionReferences: Object.freeze([...input.transactionReferences]),
    evidenceRefs: Object.freeze([...input.evidenceRefs]),
    discoveredAt: input.existing?.discoveredAt ?? input.discoveredAt,
    severity,
    assignedOwner: input.existing?.assignedOwner ?? null,
    resolutionStatus: input.existing?.resolutionStatus ?? 'OPEN',
    classification,
    resolutionHistory: Object.freeze(history),
  };
  return Object.freeze(row);
}

export function appendResolutionEvent(
  row: FinancialDiscrepancy,
  event: DiscrepancyResolutionEvent,
): FinancialDiscrepancy {
  return Object.freeze({
    ...row,
    resolutionStatus: event.status,
    resolutionHistory: Object.freeze([...row.resolutionHistory, event]),
  });
}