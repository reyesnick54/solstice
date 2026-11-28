import { createHash } from 'node:crypto';

import type { UtcInstant } from '../../../../domain/src/time.ts';

import { recordsAfterWatermark, checkpointFromRecords, type CheckpointStore } from './checkpoint.ts';
import {
  registerMatchAsDiscrepancy,
  type DiscrepancyRegistryStore,
  appendResolutionEvent,
} from './discrepancy-registry.ts';
import { runHierarchicalMatching } from './matcher.ts';
import { profileCoversRecord } from './profile.ts';
import { bindReconciliationToSettlementCertificate } from './certificate.ts';
import { buildReconciliationOperationalMetrics } from './metrics.ts';
import { heliosAnalyzeReconciliationPatterns } from './helios.ts';
import { proposeMaterialDiscrepancySuspension, type InstitutionalRiskEnginePort, type TargetedSuspensionStore } from './risk-controls.ts';
import type { ReconciliationRunMode, ReconciliationSourceSystem } from './taxonomy.ts';
import type {
  FinancialDiscrepancy,
  FinancialReconciliationRecord,
  InstitutionalReconciliationProfile,
  ReconciliationMatchResult,
  ReconciliationRunReport,
} from './types.ts';

export type ReconciliationMeshPorts = {
  readonly checkpoints: CheckpointStore;
  readonly discrepancies: DiscrepancyRegistryStore;
  readonly suspensions: TargetedSuspensionStore;
  readonly risk: InstitutionalRiskEnginePort;
};

export type MultiSourceReconciliationInput = {
  readonly institutionId: string;
  readonly profile: InstitutionalReconciliationProfile;
  readonly mode: ReconciliationRunMode;
  readonly now: UtcInstant;
  readonly correlationId: string;
  readonly internalRecords: readonly FinancialReconciliationRecord[];
  readonly externalRecords: readonly FinancialReconciliationRecord[];
  readonly evidenceRefs?: readonly string[];
};

function runIdFor(input: MultiSourceReconciliationInput): string {
  return createHash('sha256')
    .update(`${input.institutionId}:${input.mode}:${input.correlationId}:${input.now}`)
    .digest('hex')
    .slice(0, 20);
}

function metricsDigest(matches: readonly ReconciliationMatchResult[], exposure: bigint): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        matches: matches.map((m) => ({
          matchId: m.matchId,
          classification: m.classification,
          exposureMinor: m.exposureMinor.toString(),
        })),
        exposureMinor: exposure.toString(),
      }),
    )
    .digest('hex');
}

function filterTenantRecords(
  profile: InstitutionalReconciliationProfile,
  records: readonly FinancialReconciliationRecord[],
): readonly FinancialReconciliationRecord[] {
  return Object.freeze(records.filter((row) => profileCoversRecord(profile, row)));
}

function applyIncrementalWatermark(
  ports: ReconciliationMeshPorts,
  profile: InstitutionalReconciliationProfile,
  internal: readonly FinancialReconciliationRecord[],
  external: readonly FinancialReconciliationRecord[],
  mode: ReconciliationRunMode,
): { readonly internal: readonly FinancialReconciliationRecord[]; readonly external: readonly FinancialReconciliationRecord[] } {
  if (mode !== 'INCREMENTAL') {
    return { internal, external };
  }
  const internalCp = ports.checkpoints.get(profile.institutionId, 'UNIVERSAL_LEDGER');
  const externalCp = ports.checkpoints.get(profile.institutionId, 'BANK_STATEMENT');
  return Object.freeze({
    internal: recordsAfterWatermark(internal, internalCp),
    external: recordsAfterWatermark(external, externalCp),
  });
}

export class AtlasReconciliationMeshService {
  readonly ports: ReconciliationMeshPorts;

  constructor(ports: ReconciliationMeshPorts) {
    this.ports = ports;
  }

  run(input: MultiSourceReconciliationInput): {
    readonly report: ReconciliationRunReport;
    readonly discrepancies: readonly FinancialDiscrepancy[];
    readonly certificateDigest: string;
  } {
    if (input.institutionId !== input.profile.institutionId) {
      throw new Error('tenant_isolation_violation');
    }

    const runId = runIdFor(input);
    const scopedInternal = filterTenantRecords(input.profile, input.internalRecords);
    const scopedExternal = filterTenantRecords(input.profile, input.externalRecords);
    const watermarked = applyIncrementalWatermark(this.ports, input.profile, scopedInternal, scopedExternal, input.mode);

    const outcome = runHierarchicalMatching(input.profile, watermarked.internal, watermarked.external);
    const allMatches: ReconciliationMatchResult[] = [
      ...outcome.authoritative,
      ...outcome.investigationCandidates,
    ];

    const discovered: FinancialDiscrepancy[] = [];
    const evidenceRefs = input.evidenceRefs ?? [];
    for (const match of allMatches) {
      const existing = this.ports.discrepancies.get(`disc:${input.institutionId}:${match.matchId}`);
      const row = registerMatchAsDiscrepancy({
        match,
        institutionId: input.institutionId,
        materialityThresholdMinor: input.profile.materialityThresholdMinor,
        sourceSystems: ['UNIVERSAL_LEDGER', 'BANK_STATEMENT'],
        transactionReferences: Object.freeze(
          [match.leftRecordId, match.rightRecordId].filter((v): v is string => Boolean(v)),
        ),
        evidenceRefs,
        discoveredAt: input.now,
        existing,
      });
      if (row) {
        this.ports.discrepancies.upsert(row);
        discovered.push(row);
        const suspension = proposeMaterialDiscrepancySuspension({
          discrepancy: row,
          scope: 'SETTLEMENT_ROUTE',
          scopeRef: `${input.institutionId}:usd-outbound`,
          now: input.now,
          risk: this.ports.risk,
        });
        if (suspension) {
          this.ports.suspensions.put(suspension);
        }
      }
    }

    const open = this.ports.discrepancies.listByInstitution(input.institutionId);
    const unmatchedExposureMinor = open.reduce((sum, row) => sum + row.financialExposureMinor, 0n);
    const digest = metricsDigest(allMatches, unmatchedExposureMinor);

    const report: ReconciliationRunReport = Object.freeze({
      runId,
      institutionId: input.institutionId,
      mode: input.mode,
      profileId: input.profile.profileId,
      startedAt: input.now,
      completedAt: input.now,
      matches: Object.freeze(allMatches),
      unmatchedExposureMinor,
      openDiscrepancyCount: open.length,
      metricsDigest: digest,
      settlementCertificateDigest: null,
    });

    const certificate = bindReconciliationToSettlementCertificate(report, input.now);
    const reportWithCert: ReconciliationRunReport = Object.freeze({
      ...report,
      settlementCertificateDigest: certificate.certificateDigest,
    });

    this.saveCheckpoints(runId, input.profile, input.now, scopedInternal, scopedExternal);

    heliosAnalyzeReconciliationPatterns({ institutionId: input.institutionId, discrepancies: open });

    buildReconciliationOperationalMetrics({
      report: reportWithCert,
      openDiscrepancies: open,
      asOf: input.now,
    });

    return Object.freeze({
      report: reportWithCert,
      discrepancies: Object.freeze(discovered),
      certificateDigest: certificate.certificateDigest,
    });
  }

  private saveCheckpoints(
    runId: string,
    profile: InstitutionalReconciliationProfile,
    now: UtcInstant,
    internal: readonly FinancialReconciliationRecord[],
    external: readonly FinancialReconciliationRecord[],
  ): void {
    const save = (system: ReconciliationSourceSystem, records: readonly FinancialReconciliationRecord[]) => {
      const cp = checkpointFromRecords(profile.institutionId, system, runId, records, now);
      if (cp) {
        this.ports.checkpoints.save(cp);
      }
    };
    save('UNIVERSAL_LEDGER', internal);
    save('BANK_STATEMENT', external);
  }

  resumeAfterRestart(input: {
    readonly institutionId: string;
    readonly profile: InstitutionalReconciliationProfile;
    readonly now: UtcInstant;
  }): { readonly checkpointsPresent: number; readonly openDiscrepancies: number } {
    const systems: ReconciliationSourceSystem[] = ['UNIVERSAL_LEDGER', 'BANK_STATEMENT'];
    let checkpointsPresent = 0;
    for (const system of systems) {
      if (this.ports.checkpoints.get(input.institutionId, system)) {
        checkpointsPresent += 1;
      }
    }
    return Object.freeze({
      checkpointsPresent,
      openDiscrepancies: this.ports.discrepancies.listByInstitution(input.institutionId).length,
    });
  }

  resolveDiscrepancy(discrepancyId: string, actorId: string, note: string, now: UtcInstant): FinancialDiscrepancy | null {
    const row = this.ports.discrepancies.get(discrepancyId);
    if (!row) {
      return null;
    }
    const updated = appendResolutionEvent(row, {
      at: now,
      actorId,
      status: 'RESOLVED',
      note,
      evidenceRef: null,
    });
    this.ports.discrepancies.upsert(updated);
    return updated;
  }
}