import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../../config/src/clock.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';

import {
  ESC_SIMULATION_POSTURE,
  ESC_VECTOR_EXPECTATIONS,
  ESC_VALID_CAPSULE_VECTOR,
  buildEscFixtureCapsule,
  buildEscFixtureDraft,
  createPrismEscService,
  discloseEscCapsule,
  escFixtureCredential,
  materialChangeInvalidatesAuthorization,
  extractMaterialTerms,
  verifyEconomicSettlementCapsule,
  ESC_FIXTURE_NOW,
  ESC_FIXTURE_TENANT,
  ESC_FIXTURE_EXPIRES,
} from './index.ts';

describe('PRISM Economic Settlement Capsule unit', () => {
  it('exposes simulation posture', () => {
    assert.equal(ESC_SIMULATION_POSTURE.liveConnectivityEnabled, false);
    assert.equal(ESC_SIMULATION_POSTURE.mayIssueExecutionAuthority, false);
    assert.equal(ESC_SIMULATION_POSTURE.capsuleIsExecutionAuthority, false);
  });

  it('golden vectors distinguish valid and invalid commitments', () => {
    assert.equal(ESC_VECTOR_EXPECTATIONS.validSignature, true);
    assert.equal(ESC_VECTOR_EXPECTATIONS.invalidSignature, false);
    assert.equal(ESC_VECTOR_EXPECTATIONS.invalidMaterial, true);
    assert.equal(ESC_VECTOR_EXPECTATIONS.validVerification, true);
  });

  it('persists lifecycle history across restart', () => {
    const vault = new EvidenceVault(new FrozenClock(ESC_FIXTURE_NOW));
    const service = createPrismEscService(vault);
    const capsule = service.createDraft(buildEscFixtureDraft({ lifecycleStatus: 'DRAFT' }), escFixtureCredential());
    const snap = service.store.snapshot();
    const reloaded = createPrismEscService();
    reloaded.store.rehydrate(snap);
    assert.equal(reloaded.store.getCapsule(capsule.capsuleId)?.capsuleId, capsule.capsuleId);
    assert.ok(vault.list().some((row) => row.kind === 'PRISM_ECONOMIC_SETTLEMENT_CAPSULE'));
  });

  it('selective disclosure omits forbidden secrets', () => {
    const disclosed = discloseEscCapsule({
      profile: 'AUDIT_MINIMAL',
      capsule: ESC_VALID_CAPSULE_VECTOR,
      disclosedAt: ESC_FIXTURE_NOW,
    });
    assert.equal(disclosed.disclosedFields.principalSigningSecret, undefined);
  });

  it('flags material changes as authorization invalidating', () => {
    const a = extractMaterialTerms(ESC_VALID_CAPSULE_VECTOR);
    const b = { ...a, destinationAccountRef: 'acct:other' };
    assert.equal(
      materialChangeInvalidatesAuthorization(a, b, 'ref-a', 'ref-a'),
      true,
    );
  });
});