import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { systemClock } from '../../../../config/src/clock.ts';
import { asUtcInstant } from '../../../../domain/src/time.ts';
import type { FinancialDiscrepancy } from './types.ts';
import {
  AtlasReconciliationMeshService,
  InMemoryCheckpointStore,
  InMemoryDiscrepancyRegistry,
  InMemoryTargetedSuspensionStore,
  buildReconciliationOperationalMetrics,
  heliosAnalyzeReconciliationPatterns,
  runAtlasReconciliationMeshSimulations,
  runCompensatingCorrectionSimulation,
  runHierarchicalMatching,
  simulationInstitutionReconciliationProfile,
  recordsAfterWatermark,
  checkpointFromRecords,
  type FinancialReconciliationRecord,
} from './index.ts';

const INSTITUTION = 'inst:sim-bank-north';
const now = systemClock.now();

function rec(
  partial: Partial<FinancialReconciliationRecord> & Pick<FinancialReconciliationRecord, 'recordId' | 'sourceSystem' | 'amountMinor' | 'currency' | 'observedAt'>,
): FinancialReconciliationRecord {
  return Object.freeze({
    institutionId: INSTITUTION,
    accountRef: 'acct-inst:sim-bank-north-primary',
    transactionId: null,
    providerReference: null,
    settlementInstructionRef: null,
    correlationId: null,
    counterpartyEvidenceRef: null,
    nativeAtomicQuantity: null,
    finalityState: null,
    duplicateOfRecordId: null,
    ...partial,
  });
}

describe('SFF3-013 ATLAS Continuous Institutional Reconciliation Mesh', () => {
  it('matches exact provider references deterministically', () => {
    const profile = simulationInstitutionReconciliationProfile(INSTITUTION);
    const left = rec({
      recordId: 'l1',
      sourceSystem: 'UNIVERSAL_LEDGER',
      transactionId: 't-1',
      providerReference: 'p-1',
      amountMinor: 100n,
      currency: 'USD',
      observedAt: now,
    });
    const right = rec({
      recordId: 'r1',
      sourceSystem: 'BANK_STATEMENT',
      transactionId: 't-1',
      providerReference: 'p-1',
      amountMinor: 100n,
      currency: 'USD',
      observedAt: now,
    });
    const a = runHierarchicalMatching(profile, [left], [right]);
    const b = runHierarchicalMatching(profile, [left], [right]);
    assert.deepEqual(a.authoritative, b.authoritative);
    assert.equal(a.authoritative[0]?.classification, 'MATCHED');
  });

  it('does not authorize corrections from probabilistic candidates', () => {
    for (const row of runHierarchicalMatching(
      simulationInstitutionReconciliationProfile(INSTITUTION),
      [
        rec({
          recordId: 'l-fuzzy',
          sourceSystem: 'UNIVERSAL_LEDGER',
          amountMinor: 100n,
          currency: 'USD',
          observedAt: now,
        }),
      ],
      [
        rec({
          recordId: 'r-fuzzy',
          sourceSystem: 'BANK_STATEMENT',
          amountMinor: 100n,
          currency: 'USD',
          observedAt: now,
        }),
      ],
    ).investigationCandidates) {
      assert.equal(row.permitsFinancialCorrection, false);
      assert.equal(row.confidence, 'PROBABILISTIC');
    }
  });

  it('enforces tenant isolation on mesh runs', () => {
    const service = new AtlasReconciliationMeshService({
      checkpoints: new InMemoryCheckpointStore(),
      discrepancies: new InMemoryDiscrepancyRegistry(),
      suspensions: new InMemoryTargetedSuspensionStore(),
      risk: { proposeRestriction: () => ({ accepted: false, restrictionRef: null }) },
    });
    assert.throws(
      () =>
        service.run({
          institutionId: INSTITUTION,
          profile: simulationInstitutionReconciliationProfile('inst:other'),
          mode: 'FULL',
          now,
          correlationId: 'tenant',
          internalRecords: [],
          externalRecords: [],
        }),
      /tenant_isolation_violation/,
    );
  });

  it('restarts safely using checkpoints and watermarks', () => {
    const checkpoints = new InMemoryCheckpointStore();
    const profile = simulationInstitutionReconciliationProfile(INSTITUTION);
    const rows = [
      rec({
        recordId: 'w1',
        sourceSystem: 'UNIVERSAL_LEDGER',
        amountMinor: 1n,
        currency: 'USD',
        observedAt: asUtcInstant('2026-01-01T00:00:00.000Z'),
      }),
      rec({
        recordId: 'w2',
        sourceSystem: 'UNIVERSAL_LEDGER',
        amountMinor: 2n,
        currency: 'USD',
        observedAt: asUtcInstant('2026-01-02T00:00:00.000Z'),
      }),
    ];
    const cp = checkpointFromRecords(INSTITUTION, 'UNIVERSAL_LEDGER', 'run-1', rows, now);
    assert.ok(cp);
    checkpoints.save(cp!);
    const incremental = recordsAfterWatermark(rows, cp);
    assert.equal(incremental.length, 0);

    const service = new AtlasReconciliationMeshService({
      checkpoints,
      discrepancies: new InMemoryDiscrepancyRegistry(),
      suspensions: new InMemoryTargetedSuspensionStore(),
      risk: { proposeRestriction: () => ({ accepted: false, restrictionRef: null }) },
    });
    const resumed = service.resumeAfterRestart({ institutionId: INSTITUTION, profile, now });
    assert.equal(resumed.checkpointsPresent, 1);
  });

  it('exposes unresolved financial exposure in operational metrics', () => {
    const registry = new InMemoryDiscrepancyRegistry();
    const service = new AtlasReconciliationMeshService({
      checkpoints: new InMemoryCheckpointStore(),
      discrepancies: registry,
      suspensions: new InMemoryTargetedSuspensionStore(),
      risk: { proposeRestriction: () => ({ accepted: true, restrictionRef: 'r1' }) },
    });
    const profile = Object.freeze({
      ...simulationInstitutionReconciliationProfile(INSTITUTION),
      materialityThresholdMinor: 1n,
    });
    const { report } = service.run({
      institutionId: INSTITUTION,
      profile,
      mode: 'FULL',
      now,
      correlationId: 'metrics',
      internalRecords: [
        rec({
          recordId: 'm-int',
          sourceSystem: 'UNIVERSAL_LEDGER',
          transactionId: 'x1',
          amountMinor: 5000n,
          currency: 'USD',
          observedAt: now,
        }),
      ],
      externalRecords: [
        rec({
          recordId: 'm-ext',
          sourceSystem: 'BANK_STATEMENT',
          transactionId: 'x1',
          amountMinor: 100n,
          currency: 'USD',
          observedAt: now,
        }),
      ],
    });
    const metrics = buildReconciliationOperationalMetrics({
      report,
      openDiscrepancies: registry.listOpen(),
      asOf: now,
    });
    assert.ok(metrics.unresolvedExposureMinor > 0n);
    assert.ok(report.settlementCertificateDigest);
  });

  it('Helios cannot approve accounting corrections', () => {
    const insights = heliosAnalyzeReconciliationPatterns({
      institutionId: INSTITUTION,
      discrepancies: [
        Object.freeze({
          discrepancyId: 'd1',
          institutionId: INSTITUTION,
          sourceSystems: Object.freeze(['BANK_STATEMENT' as const]),
          financialExposureMinor: 10n,
          currency: 'USD',
          transactionReferences: Object.freeze(['t1']),
          evidenceRefs: Object.freeze([]),
          discoveredAt: now,
          severity: 'MEDIUM',
          assignedOwner: null,
          resolutionStatus: 'OPEN',
          classification: 'AMOUNT_MISMATCH',
          resolutionHistory: Object.freeze([]),
        } satisfies FinancialDiscrepancy),
        Object.freeze({
          discrepancyId: 'd2',
          institutionId: INSTITUTION,
          sourceSystems: Object.freeze(['BANK_STATEMENT' as const]),
          financialExposureMinor: 10n,
          currency: 'USD',
          transactionReferences: Object.freeze(['t2']),
          evidenceRefs: Object.freeze([]),
          discoveredAt: now,
          severity: 'MEDIUM',
          assignedOwner: null,
          resolutionStatus: 'OPEN',
          classification: 'AMOUNT_MISMATCH',
          resolutionHistory: Object.freeze([]),
        } satisfies FinancialDiscrepancy),
      ],
    });
    for (const insight of insights) {
      assert.equal(insight.mayApproveAccountingCorrection, false);
    }
  });

  it('runs all simulation scenarios', () => {
    const scenarios = runAtlasReconciliationMeshSimulations(now);
    for (const row of scenarios) {
      assert.equal(row.passed, true, row.scenario);
    }
  });

  it('posts authorized compensating correction through ledger port only', async () => {
    assert.equal(await runCompensatingCorrectionSimulation(now), true);
  });
});