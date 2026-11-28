import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../../../../domain/src/time.ts';
import { createSimulationPolicyEngine } from '../create.ts';
import { compilationFingerprint, compileInstitutionalPolicy } from './compile.ts';
import { composeMandatoryLayers } from './compose.ts';
import { reconstructPolicyVersion } from './commitment.ts';
import { createInstitutionalPolicyFramework } from './create.ts';
import { evaluateInstitutionalPolicy } from './evaluate.ts';
import { simulatedBankPolicyManifest, SIMULATED_BANK_FX_SOURCE_ID, SIMULATED_BANK_INSTITUTION_ID } from './fixtures/simulated-bank.ts';
import type { ReferenceRateLookup } from './fx-limits.ts';
import { analyzePolicyImpact } from './impact.ts';
import { simulateInstitutionalPolicy, simulateVersusExecutionSeparation } from './simulate.ts';
import { validateInstitutionalPolicyManifest } from './validate.ts';
import { IMPC_SCHEMA_VERSION } from './taxonomy.ts';
import type { AgentAuthorizationRule, InstitutionalPolicyManifest } from './types.ts';

const NOW = asUtcInstant('2026-11-28T12:00:00.000Z');

const rates: ReferenceRateLookup = {
  getReferenceRate(base, quote, at) {
    if (base === 'EUR' && quote === 'USD') {
      return {
        base,
        quote,
        numerator: 108n,
        denominator: 100n,
        timestamp: at,
        sourceId: SIMULATED_BANK_FX_SOURCE_ID,
      };
    }
    return undefined;
  },
};

function baseFacts(overrides: Partial<import('./types.ts').InstitutionalTransactionFacts> = {}) {
  return Object.freeze({
    actionType: 'INITIATE_PAYMENT',
    currency: 'USD',
    minorUnits: 5_000_000n,
    settlementRail: 'ACH_SIM',
    beneficiaryClass: 'APPROVED_INSTITUTIONAL',
    beneficiaryKnown: true,
    jurisdiction: 'US',
    accountClass: 'OPERATING',
    productId: 'prod_institutional_payments',
    institutionalStateAgeMs: 1_000,
    dailySpentMinorUnits: 0n,
    ...overrides,
  });
}

describe('ATLAS IMPC (SFF3-010)', () => {
  it('deterministic compilation — identical manifests yield identical content hashes', () => {
    const manifest = simulatedBankPolicyManifest();
    const a = compileInstitutionalPolicy(manifest, NOW);
    const b = compileInstitutionalPolicy(manifest, NOW);
    assert.equal(compilationFingerprint(a, b), true);
    assert.equal(a.contentHash, b.contentHash);
  });

  it('rejects invalid schema and conflicting duplicate actions', () => {
    const manifest = simulatedBankPolicyManifest();
    const bad = {
      ...manifest,
      schemaVersion: 'bad' as typeof IMPC_SCHEMA_VERSION,
      authorizedFinancialActions: ['INITIATE_PAYMENT', 'INITIATE_PAYMENT'],
      governanceApprovalReferences: [],
    } satisfies InstitutionalPolicyManifest;
    const result = validateInstitutionalPolicyManifest(bad);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.reasonCodes.includes('IMPC_SCHEMA_INVALID'));
      assert.ok(result.reasonCodes.includes('IMPC_CONFLICTING_RULE'));
      assert.ok(result.reasonCodes.includes('IMPC_MISSING_APPROVAL_REF'));
    }
  });

  it('simulated bank policy scenario — limits, agents, rails, stale state', () => {
    const manifest = simulatedBankPolicyManifest();
    const compiled = compileInstitutionalPolicy(manifest, NOW);

    const ok = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ minorUnits: 500_000n }),
      at: NOW,
      rates,
    });
    assert.equal(ok.decision, 'ALLOW');

    const overLimit = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ minorUnits: 5_000_001n }),
      at: NOW,
      rates,
    });
    assert.equal(overLimit.decision, 'BLOCK');
    assert.ok(overLimit.reasonCodes.includes('IMPC_PER_TX_LIMIT'));

    const manualReview = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ minorUnits: 1_500_000n }),
      at: NOW,
      rates,
    });
    assert.equal(manualReview.decision, 'REQUIRE_MANUAL_REVIEW');

    const badRail = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ settlementRail: 'SWIFT_LIVE' }),
      at: NOW,
      rates,
    });
    assert.ok(badRail.reasonCodes.includes('IMPC_UNSUPPORTED_SETTLEMENT_RAIL'));

    const stale = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ institutionalStateAgeMs: 999_999 }),
      at: NOW,
      rates,
    });
    assert.ok(stale.reasonCodes.includes('IMPC_STALE_INSTITUTIONAL_STATE'));

    const unqualifiedPayment = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ agentQualification: 'UNQUALIFIED' }),
      at: NOW,
      rates,
    });
    assert.ok(unqualifiedPayment.reasonCodes.includes('IMPC_AGENT_CAPABILITY_DENIED'));

    const qualifiedProposal = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ agentQualification: 'QUALIFIED', minorUnits: 500_000n }),
      at: NOW,
      rates,
    });
    assert.equal(qualifiedProposal.decision, 'ALLOW');

    const missingRates = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ currency: 'EUR', minorUnits: 500_000n }),
      at: NOW,
    });
    assert.equal(missingRates.decision, 'BLOCK');
    assert.ok(missingRates.reasonCodes.includes('IMPC_FX_VALUATION_MISSING'));

    const sim = simulateInstitutionalPolicy({ compiled, facts: baseFacts(), at: NOW, rates });
    assert.equal(simulateVersusExecutionSeparation(sim).safe, true);
  });

  it('mandatory platform control preservation blocks institution-granted permission', () => {
    const manifest = simulatedBankPolicyManifest();
    const compiled = compileInstitutionalPolicy(manifest, NOW);
    const institutional = evaluateInstitutionalPolicy({
      compiled,
      facts: baseFacts({ actionType: 'INITIATE_PAYMENT', minorUnits: 500_000n }),
      at: NOW,
      rates,
    });
    assert.equal(institutional.decision, 'ALLOW');
    const composed = composeMandatoryLayers({
      protocolDecision: 'ALLOW',
      jurisdictionalDecision: 'BLOCK',
      platformComplianceDecision: 'BLOCK',
      institutionalResult: institutional,
      customerMandateDecision: 'ALLOW',
      transactionRiskDecision: 'ALLOW',
      executionAuthorityGate: 'BLOCK',
      institutionalPolicyHash: compiled.contentHash,
      institutionalPolicyVersion: manifest.policyVersion,
    });
    assert.equal(composed.decision, 'BLOCK');
    assert.ok(composed.reasonCodes.includes('IMPC_MANDATORY_LAYER_BLOCK'));
  });

  it('lifecycle — unauthorized activation, revoke, expire, rollback, agent approval rejection', () => {
    const framework = createInstitutionalPolicyFramework();
    const manifest = simulatedBankPolicyManifest();
    const draft = framework.admin.execute({ kind: 'CREATE_DRAFT', manifest, at: NOW });
    assert.equal(draft.ok, true);
    if (!draft.ok) return;

    assert.throws(() => framework.store.activate(draft.recordId, NOW, { unauthorized: true }));

    framework.admin.execute({ kind: 'VALIDATE', recordId: draft.recordId, at: NOW });
    framework.admin.execute({ kind: 'SUBMIT_FOR_APPROVAL', recordId: draft.recordId, at: NOW });
    framework.admin.execute({
      kind: 'APPROVE',
      input: {
        recordId: draft.recordId,
        actorId: 'human_treasurer_1',
        actorKind: 'HUMAN_OPERATOR',
        approvalReference: 'gov.signoff.1',
        approvedAt: NOW,
      },
    });
    framework.admin.execute({ kind: 'ACTIVATE', recordId: draft.recordId, actorId: 'human_treasurer_1', actorKind: 'HUMAN_OPERATOR', at: NOW });

    const agentApprove = framework.admin.execute({
      kind: 'APPROVE',
      input: {
        recordId: draft.recordId,
        actorId: 'agent_self',
        actorKind: 'HUMAN_OPERATOR',
        approvalReference: 'gov.signoff.bad',
        approvedAt: NOW,
      },
    });
    assert.equal(agentApprove.ok, false);

    const v2manifest = simulatedBankPolicyManifest('2026.11.28.2');
    const draft2 = framework.admin.execute({ kind: 'CREATE_DRAFT', manifest: v2manifest, at: NOW });
    assert.equal(draft2.ok, true);
    if (!draft2.ok) return;
    framework.admin.execute({ kind: 'VALIDATE', recordId: draft2.recordId, at: NOW });
    framework.admin.execute({ kind: 'SUBMIT_FOR_APPROVAL', recordId: draft2.recordId, at: NOW });
    framework.admin.execute({
      kind: 'APPROVE',
      input: {
        recordId: draft2.recordId,
        actorId: 'human_treasurer_1',
        actorKind: 'HUMAN_OPERATOR',
        approvalReference: 'gov.signoff.2',
        approvedAt: NOW,
      },
    });
    framework.admin.execute({ kind: 'ACTIVATE', recordId: draft2.recordId, actorId: 'human_treasurer_1', actorKind: 'HUMAN_OPERATOR', at: NOW });

    framework.admin.execute({ kind: 'ROLLBACK', recordId: draft2.recordId, targetVersion: '2026.11.28.1', at: NOW });
    const active = framework.admin.getActive(SIMULATED_BANK_INSTITUTION_ID, NOW);
    assert.ok(active);
    assert.equal(active!.manifest.policyVersion, '2026.11.28.1');

    const activeRecord = framework.admin.getActive(SIMULATED_BANK_INSTITUTION_ID, NOW);
    assert.ok(activeRecord);
    framework.admin.execute({ kind: 'REVOKE', recordId: activeRecord!.recordId, at: NOW });
    const blocked = framework.evaluateActive({
      institutionId: SIMULATED_BANK_INSTITUTION_ID,
      facts: baseFacts(),
      at: NOW,
      rates,
    });
    assert.equal(blocked.decision, 'BLOCK');
  });

  it('evaluateActive fails closed when platform policy engine is not provided', () => {
    const framework = createInstitutionalPolicyFramework();
    const manifest = simulatedBankPolicyManifest();
    const draft = framework.admin.execute({ kind: 'CREATE_DRAFT', manifest, at: NOW });
    assert.equal(draft.ok, true);
    if (!draft.ok) return;
    framework.admin.execute({ kind: 'VALIDATE', recordId: draft.recordId, at: NOW });
    framework.admin.execute({ kind: 'SUBMIT_FOR_APPROVAL', recordId: draft.recordId, at: NOW });
    framework.admin.execute({
      kind: 'APPROVE',
      input: {
        recordId: draft.recordId,
        actorId: 'human_treasurer_1',
        actorKind: 'HUMAN_OPERATOR',
        approvalReference: 'gov.signoff.engine',
        approvedAt: NOW,
      },
    });
    framework.admin.execute({
      kind: 'ACTIVATE',
      recordId: draft.recordId,
      actorId: 'human_treasurer_1',
      actorKind: 'HUMAN_OPERATOR',
      at: NOW,
    });
    const result = framework.evaluateActive({
      institutionId: SIMULATED_BANK_INSTITUTION_ID,
      facts: baseFacts(),
      at: NOW,
      rates,
    });
    assert.equal(result.decision, 'BLOCK');
  });

  it('cannot activate policy permitting kernel-blocked corridor', () => {
    const engine = createSimulationPolicyEngine();
    const framework = createInstitutionalPolicyFramework();
    const manifest = {
      ...simulatedBankPolicyManifest(),
      authorizedFinancialActions: ['CREATE_BENEFICIARY', ...simulatedBankPolicyManifest().authorizedFinancialActions],
    };
    const draft = framework.admin.execute({ kind: 'CREATE_DRAFT', manifest, at: NOW });
    assert.equal(draft.ok, true);
    if (!draft.ok) return;
    framework.admin.execute({ kind: 'VALIDATE', recordId: draft.recordId, at: NOW });
    framework.admin.execute({ kind: 'SUBMIT_FOR_APPROVAL', recordId: draft.recordId, at: NOW });
    framework.admin.execute({
      kind: 'APPROVE',
      input: {
        recordId: draft.recordId,
        actorId: 'human_treasurer_1',
        actorKind: 'HUMAN_OPERATOR',
        approvalReference: 'gov.signoff.bene',
        approvedAt: NOW,
      },
    });
    framework.admin.execute({ kind: 'ACTIVATE', recordId: draft.recordId, actorId: 'human_treasurer_1', actorKind: 'HUMAN_OPERATOR', at: NOW });

    const result = framework.evaluateActive({
      institutionId: SIMULATED_BANK_INSTITUTION_ID,
      facts: baseFacts({ actionType: 'CREATE_BENEFICIARY' }),
      at: NOW,
      kernelPolicyEngine: engine,
      rates,
    });
    assert.equal(result.decision, 'BLOCK');
  });

  it('historical decision reconstruction via policy commitment', () => {
    const manifest = simulatedBankPolicyManifest();
    const compiled = compileInstitutionalPolicy(manifest, NOW);
    const evaluated = evaluateInstitutionalPolicy({ compiled, facts: baseFacts(), at: NOW, rates });
    assert.ok(evaluated.policyCommitment);
    assert.equal(reconstructPolicyVersion(evaluated.policyCommitment!, compiled), true);
  });

  it('policy impact analyzer detects spending and agent permission changes', () => {
    const before = simulatedBankPolicyManifest('1');
    const after = {
      ...simulatedBankPolicyManifest('2'),
      transactionLimits: before.transactionLimits.map((l) =>
        l.limitId === 'per-tx-usd-ceiling' ? { ...l, maxMinorUnits: '4000000' } : l,
      ),
      agentAuthorizationRules: before.agentAuthorizationRules.map((r) =>
        r.qualification === 'QUALIFIED'
          ? ({ ...r, capability: 'READ_ONLY' as const } satisfies AgentAuthorizationRule)
          : r,
      ),
    };
    const report = analyzePolicyImpact(before, after);
    assert.ok(report.changes.some((c) => c.category === 'SPENDING_LIMITS'));
    assert.ok(report.changes.some((c) => c.category === 'AGENT_PERMISSIONS'));
  });
});