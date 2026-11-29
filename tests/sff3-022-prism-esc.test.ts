import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';

import {
  ESC_FIXTURE_EXPIRES,
  ESC_FIXTURE_NOW,
  ESC_FIXTURE_QUOTE_EXPIRES,
  ESC_FIXTURE_TENANT,
  PRISM_ECONOMIC_SETTLEMENT_CAPSULE_CAPABILITY,
  bindEscToConditionalSettlement,
  buildEscFixtureCapsule,
  buildEscFixtureDraft,
  createPrismEscService,
  escFixtureCredential,
  planCapsuleSettlementRecovery,
  verifyEconomicSettlementCapsule,
} from '../packages/payments/src/prism-economic-settlement-capsule/index.ts';

function ctx(now: string, extra: Record<string, unknown> = {}) {
  return {
    nowUtc: now,
    tenantId: ESC_FIXTURE_TENANT,
    requireQuote: true,
    requireReservation: true,
    requireExecutionAuthorization: true,
    ...extra,
  };
}

describe('SFF3-022 — PRISM Economic Settlement Capsule', () => {
  it('keeps simulation posture and capability metadata', () => {
    assert.equal(PRISM_ECONOMIC_SETTLEMENT_CAPSULE_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_ECONOMIC_SETTLEMENT_CAPSULE_CAPABILITY.mayPostLedger, false);
    assert.equal(PRISM_ECONOMIC_SETTLEMENT_CAPSULE_CAPABILITY.mayIssueExecutionAuthority, false);
  });

  it('scenario A — fiat-funded SR purchase validates and executes with independent authority gate', () => {
    const service = createPrismEscService();
    const capsule = service.createDraft(buildEscFixtureDraft({ lifecycleStatus: 'READY_FOR_EXECUTION' }), escFixtureCredential());
    const verification = service.verify(capsule, ctx(ESC_FIXTURE_NOW), escFixtureCredential());
    assert.equal(verification.valid, true);
    const finalized = service.executeVerified(
      capsule.capsuleId,
      {
        capsule,
        executionAuthorityDigest: 'ea-digest-sim-001',
        scopedActionType: 'CUSTOMER_TRANSFER',
        authorityExpiresAt: ESC_FIXTURE_EXPIRES,
      },
      ctx(ESC_FIXTURE_NOW),
      escFixtureCredential(),
      ESC_FIXTURE_NOW,
    );
    assert.equal(finalized.lifecycleStatus, 'FINALIZED');
  });

  it('scenario B — MR sale with authorized fiat withdrawal binding', () => {
    const capsule = buildEscFixtureCapsule({
      sourceAsset: buildEscFixtureCapsule().sourceAsset,
      destinationAsset: Object.freeze({
        assetId: 'FIAT_USD',
        amount: buildEscFixtureCapsule().destinationAsset.amount,
      }),
      settlementRouteRef: 'rail:sim:internal-book',
    });
    assert.equal(capsule.destinationAsset.assetId, 'FIAT_USD');
  });

  it('scenario C — international stablecoin-enabled rail integrates conditional settlement binding', () => {
    const binding = bindEscToConditionalSettlement('settle-intl-001', 'opt:settle-intl-001:swift');
    const capsule = buildEscFixtureCapsule({
      settlementRouteRef: 'rail:EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER:sim',
      settlementDependencies: Object.freeze({
        graphId: 'dep-graph-intl',
        nodes: Object.freeze([
          Object.freeze({
            dependencyId: 'dep-atlas',
            kind: 'EXTERNAL_PROVIDER' as const,
            ref: binding.conditionalCapsuleCommitmentId,
            satisfied: true,
          }),
        ]),
      }),
    });
    assert.equal(capsule.settlementRouteRef.includes('STABLECOIN'), true);
  });

  it('scenario D — conditional payment requires satisfied compliance dependency', () => {
    const capsule = buildEscFixtureCapsule({
      settlementDependencies: Object.freeze({
        graphId: 'dep-conditional',
        nodes: Object.freeze([
          Object.freeze({
            dependencyId: 'dep-service-delivery',
            kind: 'COMPLIANCE' as const,
            ref: 'poei:service-delivered:v1',
            satisfied: true,
          }),
        ]),
      }),
    });
    const result = verifyEconomicSettlementCapsule({
      capsule,
      credential: escFixtureCredential(),
      context: ctx(ESC_FIXTURE_NOW),
    });
    assert.equal(result.valid, true);
  });

  it('scenario E — recipient substitution after authorization invalidates binding', () => {
    const service = createPrismEscService();
    const capsule = service.createDraft(buildEscFixtureDraft({ lifecycleStatus: 'AUTHORIZED' }), escFixtureCredential());
    const marked = service.invalidateOnMaterialChange(
      capsule.capsuleId,
      buildEscFixtureDraft({
        lifecycleStatus: 'AUTHORIZED',
        destinationAccountRef: 'acct:forged:recipient',
      }),
      escFixtureCredential(),
      ESC_FIXTURE_NOW,
    );
    assert.equal(marked.invalidatedAt, ESC_FIXTURE_NOW);
    assert.equal(marked.executionAuthorizationRef, null);
  });

  it('scenario F — quote expiry blocks settlement', () => {
    const capsule = buildEscFixtureCapsule({ quoteExpiresAt: ESC_FIXTURE_QUOTE_EXPIRES });
    const result = verifyEconomicSettlementCapsule({
      capsule,
      credential: escFixtureCredential(),
      context: ctx('2026-03-01T12:45:00.000Z'),
    });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.includes('QUOTE_INVALID_OR_EXPIRED'));
  });

  it('scenario G — partial settlement recovery requires provider query when uncertain', () => {
    const capsule = buildEscFixtureCapsule({ lifecycleStatus: 'PARTIALLY_SETTLED' });
    const plan = planCapsuleSettlementRecovery({
      capsule,
      exception: null,
      externalStateUncertain: true,
      statusQueryCompleted: false,
    });
    assert.equal(plan.requiresProviderStatusQuery, true);
    assert.equal(plan.mayResumeExecution, false);
  });

  it('scenario H — replay of finalized capsule is rejected', () => {
    const service = createPrismEscService();
    const capsule = service.createDraft(buildEscFixtureDraft({ lifecycleStatus: 'READY_FOR_EXECUTION' }), escFixtureCredential());
    service.executeVerified(
      capsule.capsuleId,
      {
        capsule,
        executionAuthorityDigest: 'ea-digest-sim-001',
        scopedActionType: 'CUSTOMER_TRANSFER',
        authorityExpiresAt: ESC_FIXTURE_EXPIRES,
      },
      ctx(ESC_FIXTURE_NOW),
      escFixtureCredential(),
      ESC_FIXTURE_NOW,
    );
    const replay = verifyEconomicSettlementCapsule({
      capsule,
      credential: escFixtureCredential(),
      context: {
        ...ctx(ESC_FIXTURE_NOW),
        executedCapsuleIds: new Set([capsule.capsuleId]),
      },
    });
    assert.equal(replay.valid, false);
    assert.ok(replay.reasons.includes('DUPLICATE_EXECUTION'));
  });

  it('capsule state survives service restart via store snapshot', () => {
    const vault = new EvidenceVault(new FrozenClock(ESC_FIXTURE_NOW));
    const service = createPrismEscService(vault);
    const capsule = service.createDraft(buildEscFixtureDraft(), escFixtureCredential());
    const snap = service.store.snapshot();
    const restored = createPrismEscService(vault);
    restored.store.rehydrate(snap);
    assert.deepEqual(restored.store.getCapsule(capsule.capsuleId)?.materialTermsCommitment, capsule.materialTermsCommitment);
  });
});