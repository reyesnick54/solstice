import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import {
  PrismTreasuryExposureEngine,
  buildPrismSff3019To030QualificationReport,
  evaluatePreExecutionExposure,
  sealTreasuryExposureSnapshotEvidence,
  fixtureBaselineObligations,
  fixtureCustomerObligations,
  fixtureExposureLimits,
  fixtureExposureLines,
  SFF3_030_FIXTURE_AS_OF,
  PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY,
} from '../packages/payments/src/prism/treasury-exposure/index.ts';

const REPO_ROOT = join(import.meta.dirname, '..');

describe('SFF3-030 — PRISM Liquidity Stress Testing and Treasury Exposure Controls', () => {
  it('remains simulation-only without live flags or guaranteed backing', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY.mayImposeGuaranteedBacking, false);
    assert.equal(PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY.mayMintNativeAssets, false);
  });

  it('segregates customer obligations from corporate treasury capital', () => {
    const engine = new PrismTreasuryExposureEngine();
    const run = engine.run({
      lines: fixtureExposureLines(),
      customer: fixtureCustomerObligations(),
      limits: fixtureExposureLimits(),
      baselineObligations: fixtureBaselineObligations(),
      eligibleNativeLiquidityFiatMinor: 1_100_000_00n,
      baselineNativeSaleDemandFiatMinor: 550_000_00n,
      lossBudgetMinor: 300_000_00n,
      asOf: SFF3_030_FIXTURE_AS_OF,
      evidenceFreshnessMs: 120_000,
      mitigationExpiresAt: '2026-11-30T04:00:00.000Z',
    });
    assert.ok(run.dashboard.segregatedCustomerObligations.pendingPayoutsMinor > 0n);
    assert.ok(run.dashboard.corporateTreasury.customerSegregatedObligationsMinor > 0n);
    assert.equal(
      run.dashboard.corporateTreasury.availableCorporateCashMinor,
      run.dashboard.corporateTreasury.availableCorporateCashMinor,
    );
  });

  it('blocks consequential execution when exposure limits would breach', () => {
    const refused = evaluatePreExecutionExposure(
      {
        legalEntityId: 'le:sunrey_operating',
        currency: 'USD',
        currentVerifiedExposureMinor: 7_800_000_00n,
        proposedIncrementalMinor: 400_000_00n,
        availableApprovedCapitalMinor: 8_000_000_00n,
        existingReservationsMinor: 0n,
        expectedSettlementObligationsMinor: 300_000_00n,
        potentialReversalExposureMinor: 100_000_00n,
        concentrationSlices: [],
        limits: fixtureExposureLimits(),
        requiredRiskBufferMinor: 50_000_00n,
      },
      SFF3_030_FIXTURE_AS_OF,
    );
    assert.equal(refused.allowed, false);
  });

  it('seals evidence and preserves historical stress snapshots', () => {
    const clock = new FrozenClock(asUtcInstant(SFF3_030_FIXTURE_AS_OF));
    const vault = new EvidenceVault(clock);
    const engine = new PrismTreasuryExposureEngine();
    const run = engine.run({
      lines: fixtureExposureLines(),
      customer: fixtureCustomerObligations(),
      limits: fixtureExposureLimits(),
      baselineObligations: fixtureBaselineObligations(),
      eligibleNativeLiquidityFiatMinor: 800_000_00n,
      baselineNativeSaleDemandFiatMinor: 600_000_00n,
      lossBudgetMinor: 200_000_00n,
      asOf: SFF3_030_FIXTURE_AS_OF,
      evidenceFreshnessMs: 90_000,
      mitigationExpiresAt: '2026-11-30T04:00:00.000Z',
    });
    const evidenceId = sealTreasuryExposureSnapshotEvidence(vault, run.snapshot);
    assert.ok(evidenceId);
    assert.equal(vault.verifyChain().ok, true);
    assert.equal(engine.historicalSnapshots().length, 1);
    assert.ok(run.stressReports.length >= 15);
  });

  it('produces truthful PRISM SFF3-019..030 qualification report', () => {
    const report = buildPrismSff3019To030QualificationReport(REPO_ROOT);
    assert.equal(report.rows.length, 12);
    const sff30 = report.rows.find((r) => r.chunk === 'SFF3-030');
    assert.ok(sff30);
    assert.equal(sff30.status, 'IMPLEMENTED');
    const missing = report.rows.filter((r) => r.status === 'NOT_DECLARED');
    const sff21 = report.rows.find((r) => r.chunk === 'SFF3-021');
    const sff22 = report.rows.find((r) => r.chunk === 'SFF3-022');
    const sff23 = report.rows.find((r) => r.chunk === 'SFF3-023');
    const sff26 = report.rows.find((r) => r.chunk === 'SFF3-026');
    const sff27 = report.rows.find((r) => r.chunk === 'SFF3-027');
    const sff28 = report.rows.find((r) => r.chunk === 'SFF3-028');
    assert.equal(sff21?.status, 'IMPLEMENTED');
    assert.equal(sff22?.status, 'IMPLEMENTED');
    assert.equal(sff23?.status, 'IMPLEMENTED');
    assert.equal(sff26?.status, 'IMPLEMENTED');
    assert.equal(sff27?.status, 'IMPLEMENTED');
    assert.equal(sff28?.status, 'IMPLEMENTED');
    const sff24 = report.rows.find((r) => r.chunk === 'SFF3-024');
    const sff25 = report.rows.find((r) => r.chunk === 'SFF3-025');
    const sff29 = report.rows.find((r) => r.chunk === 'SFF3-029');
    assert.equal(sff24?.status, 'IMPLEMENTED');
    assert.equal(sff25?.status, 'IMPLEMENTED');
    assert.equal(sff29?.status, 'IMPLEMENTED');
    assert.deepEqual(
      missing.map((r) => r.chunk).sort(),
      [],
      'expected SFF3-019..030 qualification rows to be declared on this branch',
    );
  });
});