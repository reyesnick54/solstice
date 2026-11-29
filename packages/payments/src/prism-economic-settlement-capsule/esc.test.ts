import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ESC_EVIDENCE_KIND,
  ESC_SIMULATION_POSTURE,
  ESC_VECTOR_EXPECTATIONS,
  ESC_VALID_CAPSULE_VECTOR,
  buildEscFixtureDraft,
  createPrismEscService,
  discloseEscCapsule,
  escFixtureCredential,
  materialChangeInvalidatesAuthorization,
  extractMaterialTerms,
  verifyEconomicSettlementCapsule,
  ESC_FIXTURE_NOW,
  ESC_FIXTURE_TENANT,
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
    const sealed: { kind: string; evidenceId: string }[] = [];
    const service = createPrismEscService({
      seal(kind, payload) {
        sealed.push({ kind, evidenceId: `ev:${sealed.length + 1}` });
        return { evidenceId: `ev:${sealed.length}` };
      },
    });
    const capsule = service.createDraft(buildEscFixtureDraft({ lifecycleStatus: 'DRAFT' }), escFixtureCredential());
    const snap = service.store.snapshot();
    const reloaded = createPrismEscService();
    reloaded.store.rehydrate(snap);
    assert.equal(reloaded.store.getCapsule(capsule.capsuleId)?.capsuleId, capsule.capsuleId);
    assert.ok(sealed.some((row) => row.kind === ESC_EVIDENCE_KIND));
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

  it('verification enforces tenant binding', () => {
    const result = verifyEconomicSettlementCapsule({
      capsule: ESC_VALID_CAPSULE_VECTOR,
      credential: escFixtureCredential(),
      context: { nowUtc: ESC_FIXTURE_NOW, tenantId: 'other-tenant' },
    });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.includes('CROSS_TENANT_CAPSULE'));
  });
});