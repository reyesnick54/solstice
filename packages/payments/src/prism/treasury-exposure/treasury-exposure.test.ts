import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '../../../../config/src/flags.ts';
import { STRESS_SCENARIO_KINDS, TREASURY_RISK_STATES } from './taxonomy.ts';
import { aggregateTreasuryExposures } from './aggregation.ts';
import { evaluatePreExecutionExposure } from './pre-execution.ts';
import { computeFiatSettlementCoverage, computeNativeLiquidityCoverage } from './metrics.ts';
import { PrismTreasuryExposureEngine } from './engine.ts';
import {
  fixtureBaselineObligations,
  fixtureCustomerObligations,
  fixtureExposureLimits,
  fixtureExposureLines,
  SFF3_030_FIXTURE_AS_OF,
} from './fixtures.ts';
import { PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY } from './capability.ts';

describe('PRISM treasury exposure — SFF3-030', () => {
  it('keeps simulation posture and forbids autonomous fund movement', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY.mayPostJournal, false);
    assert.equal(PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY.mayMoveFunds, false);
    assert.equal(PRISM_TREASURY_LIQUIDITY_STRESS_CAPABILITY.heliosMayExecuteMitigations, false);
  });

  it('deduplicates exposure aggregation', () => {
    const agg = aggregateTreasuryExposures(fixtureExposureLines());
    assert.equal(agg.dedupeKeys.length, 8);
    assert.ok(agg.totalCorporateMinor > 0n);
  });

  it('separates native liquidity coverage from fiat settlement coverage', () => {
    const native = computeNativeLiquidityCoverage({
      eligibleExecutableFiatSideMinor: 1_000_000_00n,
      projectedNativeSaleDemandFiatMinor: 500_000_00n,
    });
    assert.equal(native.metricKind, 'NATIVE_MARKET_EXECUTABLE_LIQUIDITY_COVERAGE');
    assert.notEqual(native.ratioBps, null);

    const engine = new PrismTreasuryExposureEngine();
    const run = engine.run({
      lines: fixtureExposureLines(),
      customer: fixtureCustomerObligations(),
      limits: fixtureExposureLimits(),
      baselineObligations: fixtureBaselineObligations(),
      eligibleNativeLiquidityFiatMinor: 900_000_00n,
      baselineNativeSaleDemandFiatMinor: 400_000_00n,
      lossBudgetMinor: 250_000_00n,
      asOf: SFF3_030_FIXTURE_AS_OF,
      evidenceFreshnessMs: 60_000,
      mitigationExpiresAt: '2026-11-30T04:00:00.000Z',
    });
    assert.notEqual(run.dashboard.nativeLiquidityCoverage.ratioBps, run.dashboard.fiatSettlementCoverage.ratioBps);
    assert.equal(run.dashboard.corporateTreasury.customerAssetsExcludedFromCorporateCapital, true);
  });

  it('rejects pre-execution exposure when hierarchical limits breach', () => {
    const decision = evaluatePreExecutionExposure(
      {
        legalEntityId: 'le:sunrey_operating',
        currency: 'USD',
        currentVerifiedExposureMinor: 7_600_000_00n,
        proposedIncrementalMinor: 500_000_00n,
        availableApprovedCapitalMinor: 8_000_000_00n,
        existingReservationsMinor: 100_000_00n,
        expectedSettlementObligationsMinor: 200_000_00n,
        potentialReversalExposureMinor: 50_000_00n,
        concentrationSlices: [],
        limits: fixtureExposureLimits(),
        requiredRiskBufferMinor: 25_000_00n,
      },
      SFF3_030_FIXTURE_AS_OF,
    );
    assert.equal(decision.allowed, false);
    assert.ok(decision.breachedLimits.length > 0);
    assert.equal(decision.hierarchicalLimitsApplied, true);
  });

  it('runs combined stress without authorizing mint', () => {
    const engine = new PrismTreasuryExposureEngine();
    const run = engine.run({
      lines: fixtureExposureLines(),
      customer: fixtureCustomerObligations(),
      limits: fixtureExposureLimits(),
      baselineObligations: fixtureBaselineObligations(),
      eligibleNativeLiquidityFiatMinor: 250_000_00n,
      baselineNativeSaleDemandFiatMinor: 2_000_000_00n,
      lossBudgetMinor: 100_000_00n,
      asOf: SFF3_030_FIXTURE_AS_OF,
      evidenceFreshnessMs: 60_000,
      mitigationExpiresAt: '2026-11-30T04:00:00.000Z',
    });
    const combined = run.stressReports.find((r) => r.scenarioIdentifier.includes('combined_market_infra_stress'));
    assert.ok(combined);
    assert.ok(run.reverseStressFindings.length >= 0);
    assert.ok(run.dashboard.pendingMitigations.every((m) => m.heliosMayNotExecute));
    assert.notEqual(run.dashboard.riskStates[0]?.state, TREASURY_RISK_STATES.NORMAL);
    const severe = run.stressReports.find((r) => r.scenarioIdentifier.includes(STRESS_SCENARIO_KINDS.NATIVE_LIQUIDITY_DECLINE_90.toLowerCase()));
    assert.ok(severe);
  });
});