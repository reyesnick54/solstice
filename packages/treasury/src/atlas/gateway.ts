import { randomUUID } from 'node:crypto';

import type { Clock } from '../../../config/src/clock.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import {
  asEvidenceRefId,
  asInstitutionId,
  asInstitutionalObservationId,
  asPseudonymousAccountRef,
  asTenantId,
  type InstitutionId,
  type TenantId,
} from './ids.ts';
import { freezeInstitutionalObservation } from './observation.ts';
import type { AttestationStatus, SequenceAssuranceLevel } from './taxonomy.ts';
import type { InstitutionalFinancialObservation } from './clt-types.ts';

/**
 * ATLAS Institutional Integration Gateway — transport and authentication boundary.
 * Fixtures and simulation only. Never posts to the Universal Ledger.
 */
export type InstitutionalAccountReport = {
  readonly institutionId: string;
  readonly tenantId: string;
  readonly pseudonymousAccountRef: string;
  readonly currency: string;
  readonly reportedLedgerBalanceMinor: bigint;
  readonly reportedAvailableBalanceMinor: bigint;
  readonly reservedBalanceMinor?: bigint | null;
  readonly restrictedBalanceMinor?: bigint | null;
  readonly sourceEventSequence?: bigint | null;
  readonly sourceTimestamp: UtcInstant;
  readonly attestationStatus: AttestationStatus;
  readonly sequenceAssurance: SequenceAssuranceLevel;
  readonly idempotencyKey: string;
};

export type InstitutionalIntegrationGateway = {
  readonly institutionId: InstitutionId;
  pullAccountReports(since?: UtcInstant): Promise<readonly InstitutionalAccountReport[]>;
};

export function observationFromGatewayReport(
  report: InstitutionalAccountReport,
  clock: Clock,
  sourceEvidenceRef?: string,
): InstitutionalFinancialObservation {
  return freezeInstitutionalObservation({
    observationId: asInstitutionalObservationId(`cltobs_${randomUUID()}`),
    institutionId: asInstitutionId(report.institutionId),
    tenantId: asTenantId(report.tenantId),
    pseudonymousAccountRef: asPseudonymousAccountRef(report.pseudonymousAccountRef),
    currency: report.currency,
    reportedLedgerBalanceMinor: report.reportedLedgerBalanceMinor,
    reportedAvailableBalanceMinor: report.reportedAvailableBalanceMinor,
    reservedBalanceMinor: report.reservedBalanceMinor ?? null,
    restrictedBalanceMinor: report.restrictedBalanceMinor ?? null,
    sourceEventSequence: report.sourceEventSequence ?? null,
    sourceTimestamp: report.sourceTimestamp,
    ingestedAt: clock.now(),
    sourceEvidenceRef: asEvidenceRefId(sourceEvidenceRef ?? `evidence_sim_${randomUUID()}`),
    attestationStatus: report.attestationStatus,
    idempotencyKey: report.idempotencyKey,
    sequenceAssurance: report.sequenceAssurance,
  });
}

/** In-memory gateway for simulation and tests. */
export class SimulationInstitutionalGateway implements InstitutionalIntegrationGateway {
  readonly institutionId: InstitutionId;
  private readonly tenantId: TenantId;
  private readonly queue: InstitutionalAccountReport[] = [];
  private failRemaining: number;
  private readonly failError: string;

  constructor(input: {
    readonly institutionId: InstitutionId;
    readonly tenantId: TenantId;
    readonly failNext?: { count: number; error: string };
  }) {
    this.institutionId = input.institutionId;
    this.tenantId = input.tenantId;
    this.failRemaining = input.failNext?.count ?? 0;
    this.failError = input.failNext?.error ?? 'provider unavailable';
  }

  enqueue(report: Omit<InstitutionalAccountReport, 'institutionId' | 'tenantId'>): void {
    this.queue.push({
      institutionId: this.institutionId,
      tenantId: this.tenantId,
      ...report,
    });
  }

  async pullAccountReports(): Promise<readonly InstitutionalAccountReport[]> {
    if (this.failRemaining > 0) {
      this.failRemaining -= 1;
      throw new Error(this.failError);
    }
    const batch = [...this.queue];
    this.queue.length = 0;
    return Object.freeze(batch);
  }
}