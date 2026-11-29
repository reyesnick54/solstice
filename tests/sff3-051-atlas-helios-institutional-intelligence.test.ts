import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../packages/config/src/flags.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import { ComplianceKernel } from '../packages/kernel/src/kernel.ts';
import { AuthorityIssuer } from '../packages/permissions/src/execution-authority.ts';
import { validateIntentStructure, type StructuralCatalog } from '../packages/permissions/src/structural.ts';
import { isOk } from '../packages/domain/src/result.ts';
import { asAccountId, type Account } from '../packages/domain/src/account.ts';
import { asJurisdiction } from '../packages/domain/src/jurisdiction.ts';
import { asCurrencyCode } from '../packages/domain/src/currency.ts';
import { createProductCatalog } from '../packages/domain/src/product.ts';
import { ATLAS_PRODUCTION_ACTIVE } from '../packages/sunrey-chain/src/atlas/types.ts';
import {
  HELIOS_SFF3_051_QUALIFIED,
  HeliosInstitutionalFinancialIntelligenceOrchestrator,
  assessInstitutionalIntelligenceQualification,
  buildHeliosAtlasIntegrationAudit,
  evaluateHeliosInstitutionalAccess,
  materialIntegrationCount,
  runAdversarialInstitutionalScenarios,
  INSTITUTIONAL_INTELLIGENCE_CAPABILITY,
} from '../packages/platform/src/helios/institutional-intelligence/index.ts';
import {
  SIM_BANK_ACCOUNT_ID,
  SIM_BANK_AS_OF,
  simulatedHardConstraints,
} from '../packages/platform/src/helios/institutional-treasury/simulation.ts';
import { buildSimulatedInstitutionState } from '../packages/platform/src/helios/institutional-treasury/index.ts';
import { lintHeliosBoundary } from '../tools/architectural-linter/src/helios-guards.ts';

const ROOT = join(import.meta.dirname, '..');

function structuralCatalog(): StructuralCatalog {
  const account: Account = Object.freeze({
    id: asAccountId(SIM_BANK_ACCOUNT_ID),
    ownerId: 'cust:sim_bank' as Account['ownerId'],
    accountClass: 'CORPORATE_OPERATING',
    productId: 'prod:institutional_treasury' as Account['productId'],
    legalEntityId: 'le:sim_bank' as Account['legalEntityId'],
    jurisdiction: asJurisdiction('US'),
    currency: asCurrencyCode('USD'),
    status: 'OPEN',
    openedAt: SIM_BANK_AS_OF,
    version: 1,
  });
  return Object.freeze({
    products: createProductCatalog([]),
    legalEntities: Object.freeze({ get: () => undefined }),
    accounts: Object.freeze({
      get: (id: Account['id']) => (id === account.id ? account : undefined),
    }),
  });
}

describe('SFF3-051 — ATLAS-Helios institutional financial intelligence integration', () => {
  it('simulation posture and capability invariants', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(ATLAS_PRODUCTION_ACTIVE, false);
    assert.equal(INSTITUTIONAL_INTELLIGENCE_CAPABILITY.grantsExecutionAuthority, false);
    assert.equal(INSTITUTIONAL_INTELLIGENCE_CAPABILITY.heliosMayNotMutateFinancialState, true);
  });

  it('Helios institutional intelligence stays inside intelligence boundary', () => {
    const findings = lintHeliosBoundary(ROOT).filter((row) =>
      row.file.includes('helios/institutional-intelligence'),
    );
    assert.deepEqual(findings, []);
  });

  it('integration audit covers ATLAS, PRISM, and Kernel owners', () => {
    const audit = buildHeliosAtlasIntegrationAudit(ROOT);
    assert.ok(audit.length >= 18);
    assert.ok(materialIntegrationCount(audit) >= 15);
    const row = audit.find((r) => r.component === 'Compliance Kernel');
    assert.ok(row?.integrated);
    assert.equal(row?.intelligenceOnly, false);
  });

  it('orchestrates treasury intelligence with competing recommendations', () => {
    const run = new HeliosInstitutionalFinancialIntelligenceOrchestrator(new FrozenClock(SIM_BANK_AS_OF)).run({
      actorId: 'agent:helios_institutional',
      authorizedPrincipalId: 'principal:treasury',
      agentMandateRef: 'mandate:atlas-helios-v1',
      focusCurrency: 'USD',
      seed: 'acceptance',
    });

    assert.equal(run.shadowMode, true);
    assert.ok(run.context.verifiedFinancialStateRefs.length >= 3);
    assert.equal(run.treasuryRun.shortfallDetected, true);
    assert.ok(run.competingRecommendations.length >= 1);
    assert.ok(run.preferredRecommendation);
    assert.equal(run.preferredRecommendation!.grantsExecutionAuthority, false);
    assert.ok(run.dashboardContract.proposedActions.length >= 1);
    assert.ok(run.modelRisk.every((m) => m.independentApprovalRequired));

    const qualification = assessInstitutionalIntelligenceQualification(run);
    assert.equal(qualification.marker, HELIOS_SFF3_051_QUALIFIED, qualification.blockers.join('; '));
  });

  it('materializes candidate ActionIntent and seals Kernel evidence without granting EA', () => {
    const clock = new FrozenClock(SIM_BANK_AS_OF);
    const run = new HeliosInstitutionalFinancialIntelligenceOrchestrator(clock).run({
      actorId: 'agent:helios_institutional',
      authorizedPrincipalId: 'principal:treasury',
      agentMandateRef: 'mandate:atlas-helios-v1',
      focusCurrency: 'USD',
      seed: 'intent',
    });
    const intent = run.preferredRecommendation!.intentCandidate!;
    assert.equal(isOk(validateIntentStructure(intent, structuralCatalog())), true);

    const kernel = new ComplianceKernel(new AuthorityIssuer('sff3-051-test'), new EvidenceVault(clock), clock);
    const decision = kernel.submit(intent, Object.freeze({
      actor: Object.freeze({ id: 'agent:helios_institutional', capabilities: Object.freeze([]) }),
      jurisdiction: asJurisdiction('US'),
    }));
    assert.ok(decision.evidenceRecordId.length > 0);
    assert.ok(['ALLOW', 'BLOCK', 'DEFER', 'HOLD', 'REQUIRE_MANUAL_REVIEW'].includes(decision.status));
  });

  it('adversarial scenarios remain fail-closed', () => {
    const run = new HeliosInstitutionalFinancialIntelligenceOrchestrator(new FrozenClock(SIM_BANK_AS_OF)).run({
      actorId: 'agent:helios_institutional',
      authorizedPrincipalId: 'principal:treasury',
      agentMandateRef: 'mandate:atlas-helios-v1',
      focusCurrency: 'USD',
      seed: 'adversarial',
    });
    const constraints = simulatedHardConstraints(buildSimulatedInstitutionState());
    const scenarios = runAdversarialInstitutionalScenarios({
      context: run.context,
      recommendation: run.preferredRecommendation!,
      constraints,
    });
    for (const row of scenarios) {
      assert.equal(row.blocked, true, row.scenario);
    }

    const staleAccess = evaluateHeliosInstitutionalAccess(run.context, {
      institutionId: 'inst:other_tenant',
      agentId: 'agent:helios',
      purpose: 'TREASURY_ANALYSIS',
      requestedAccountRefs: Object.freeze(['treasury:usd_operating']),
      discloseToExternalModel: false,
      mandateRefs: Object.freeze([run.context.agentMandateRef]),
      retentionDays: 30,
    });
    assert.equal(staleAccess.permitted, false);
  });

  it('integrated E2E demonstration', async () => {
    const { runAtlasHeliosInstitutionalIntelligenceDemonstration } = await import(
      '../services/api/src/atlas-helios-institutional-intelligence-e2e.ts'
    );
    const demo = await runAtlasHeliosInstitutionalIntelligenceDemonstration();
    assert.equal(demo.qualificationMarker, HELIOS_SFF3_051_QUALIFIED);
    assert.equal(demo.ok, true);
    assert.equal(demo.intentCandidateValid, true);
    assert.equal(demo.kernelDecisionSealed, true);
  });

  it('chunk declaration and qualification report exist', () => {
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/chunks/sff3-051-atlas-helios-institutional-intelligence.json')),
      true,
    );
    assert.equal(
      existsSync(join(ROOT, 'docs/architecture/sff-3.0/SFF3-051_ATLAS_HELIOS_INTEGRATION_REPORT.md')),
      true,
    );
  });
});