import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { ENVIRONMENT } from '../packages/config/src/flags.ts';
import { asAccountId, type Account } from '../packages/domain/src/account.ts';
import { asJurisdiction } from '../packages/domain/src/jurisdiction.ts';
import { isOk } from '../packages/domain/src/result.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import { ComplianceKernel } from '../packages/kernel/src/kernel.ts';
import type { KernelFacts } from '../packages/kernel/src/proofs.ts';
import { AuthorityIssuer } from '../packages/permissions/src/execution-authority.ts';
import { validateIntentStructure, type StructuralCatalog } from '../packages/permissions/src/structural.ts';
import { ACTION_TYPES } from '../packages/permissions/src/action-types.ts';
import {
  HELIOS_SFF3_016_QUALIFIED,
  HeliosInstitutionalTreasuryEngine,
  ROUTE_PRICE_CLASSIFICATIONS,
  SIM_BANK_ACCOUNT_ID,
  SIM_BANK_AS_OF,
  SIM_BANK_INSTITUTION_ID,
  assessInstitutionalTreasuryQualification,
  buildSimulatedInstitutionState,
  simulatedHardConstraints,
  simulatedProviderRoutes,
} from '../packages/platform/src/helios/institutional-treasury/index.ts';
import { lintHeliosBoundary } from '../tools/architectural-linter/src/helios-guards.ts';

function structuralCatalog(accountId = SIM_BANK_ACCOUNT_ID): StructuralCatalog {
  const account: Account = Object.freeze({
    id: asAccountId(accountId),
    ownerId: 'cust:sim_bank' as Account['ownerId'],
    accountClass: 'INSTITUTIONAL_OPERATING',
    productId: 'prod:institutional_treasury' as Account['productId'],
    legalEntityId: 'le:sim_bank' as Account['legalEntityId'],
    jurisdiction: asJurisdiction('US'),
    currency: 'USD',
    status: 'OPEN',
    openedAt: SIM_BANK_AS_OF,
    statusChangedAt: SIM_BANK_AS_OF,
    idempotencyKey: 'sim-bank-account',
  });
  return Object.freeze({
    products: new Map(),
    legalEntities: new Map(),
    accounts: Object.freeze({
      get: (id: Account['id']) => (id === account.id ? account : undefined),
      list: () => Object.freeze([account]),
    }),
  });
}

function kernelFacts(accountId = SIM_BANK_ACCOUNT_ID): KernelFacts {
  return Object.freeze({
    actor: Object.freeze({ id: 'agent:helios_treasury', role: 'AGENT', capabilities: Object.freeze([]) }),
    jurisdiction: asJurisdiction('US'),
    policyIdentity: Object.freeze({
      institutionId: SIM_BANK_INSTITUTION_ID,
      policyPackId: 'pack:institutional-treasury-v1',
    }),
    amount: undefined,
    sourceAccount: undefined,
    destinationAccount: undefined,
    compliance: Object.freeze({ sanctionsClear: true, pepClear: true }),
  });
}

describe('SFF3-016 — ATLAS Helios predictive treasury and liquidity engine', () => {
  it('stays inside Helios boundary without Execution Authority or journal paths', () => {
    const findings = lintHeliosBoundary(process.cwd()).filter((row) =>
      row.file.includes('helios/institutional-treasury'),
    );
    assert.deepEqual(findings, []);
  });

  it('simulation posture remains separated from production', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    const state = buildSimulatedInstitutionState();
    assert.equal(state.simulationOnly, true);
    assert.equal(state.heliosMayNotMutateFinancialState, true);
  });

  it('detects USD liquidity shortfall, ranks funding routes, and proposes Kernel-gated intent', () => {
    const clock = new FrozenClock(SIM_BANK_AS_OF);
    const engine = new HeliosInstitutionalTreasuryEngine({ clock });
    const state = buildSimulatedInstitutionState();
    const run = engine.run({
      state,
      routes: simulatedProviderRoutes(),
      constraints: simulatedHardConstraints(state),
      actorId: 'agent:helios_treasury',
      focusCurrency: 'USD',
      seed: 'acceptance',
    });

    assert.equal(run.shortfallDetected, true);
    assert.deepEqual([...run.shortfallCurrencies], ['USD']);
    assert.ok(run.fundingAlternatives.length >= 3);

    const unavailable = run.fundingAlternatives.find((a) => a.route.routeId === 'route:usd_stablecoin_future');
    assert.ok(unavailable);
    assert.equal(unavailable.route.priceClassification, ROUTE_PRICE_CLASSIFICATIONS.UNAVAILABLE);
    assert.equal(unavailable.feasible, false);

    const stale = run.fundingAlternatives.find((a) => a.route.routeId === 'route:usd_swift_stale');
    assert.ok(stale);
    assert.equal(stale.route.priceClassification, ROUTE_PRICE_CLASSIFICATIONS.INDICATIVE);

    assert.ok(run.recommendation);
    assert.equal(run.recommendation.grantsExecutionAuthority, false);
    assert.equal(run.recommendation.heliosMayNotExecute, true);
    assert.ok(run.recommendation.assumptions.length > 0);
    assert.ok(run.recommendation.uncertainty.pointEstimateMinor >= 0n);
    assert.ok(run.recommendation.intentTemplate);

    const intent = run.recommendation.intentTemplate!;
    assert.equal(intent.actionType, ACTION_TYPES.PROPOSE_TREASURY_REBALANCE);
    assert.equal(isOk(validateIntentStructure(intent, structuralCatalog())), true);

    const kernel = new ComplianceKernel(new AuthorityIssuer('sff3-016-test'), new EvidenceVault(clock), clock);
    const decision = kernel.submit(intent, kernelFacts());
    assert.ok(['ALLOW', 'BLOCK', 'DEFER', 'HOLD', 'REQUIRE_MANUAL_REVIEW'].includes(decision.status));
    assert.ok(decision.evidenceRecordId.length > 0);

    const qualification = assessInstitutionalTreasuryQualification(run);
    assert.equal(qualification.marker, HELIOS_SFF3_016_QUALIFIED, qualification.blockers.join('; '));
    assert.ok(run.shadowOutcome);
    assert.equal(run.shadowOutcome.paperOnly, true);
    assert.ok(run.dashboard.length >= 3);
    assert.ok(run.performance.baselineReferenceErrorBps >= 0);
  });

  it('compares forecast models to deterministic baselines without claiming fabricated accuracy', () => {
    const run = new HeliosInstitutionalTreasuryEngine({ clock: new FrozenClock(SIM_BANK_AS_OF) }).run({
      state: buildSimulatedInstitutionState(),
      routes: simulatedProviderRoutes(),
      constraints: simulatedHardConstraints(buildSimulatedInstitutionState()),
      actorId: 'agent:helios_treasury',
      focusCurrency: 'USD',
      seed: 'forecast',
    });
    for (const forecast of run.forecasts) {
      assert.equal(forecast.predictiveClaim, true);
      assert.ok(Number.isFinite(forecast.baselineErrorBps));
      assert.ok(Number.isFinite(forecast.modelErrorBps));
      assert.ok(forecast.sourceEvidenceRefs.length > 0);
    }
  });
});