import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { translateEconomicMessageToActionIntent } from './action-intent-translation.ts';
import { empPayloadCommitmentId } from './commitment.ts';
import { defaultEmpSchemaRegistry } from './schema-registry.ts';
import { runEmpSimulationScenarios } from './scenarios.ts';
import { evaluateEmpSovereignAssetFirewall } from './sovereign-asset-guard.ts';
import { defaultEmpValidationEngine } from './validation-engine.ts';
import {
  FIXTURE_PAYMENT_REQUEST,
  FIXTURE_TEXT_MESSAGE,
  EMP_FIXTURE_EXPIRES,
  EMP_FIXTURE_NOW,
} from './fixtures.ts';
import type { EmpPaymentRequestPayload, EmpValidationContext } from './types.ts';

function ctx(overrides: Partial<EmpValidationContext> = {}): EmpValidationContext {
  return {
    nowUtc: EMP_FIXTURE_NOW,
    senderAuthenticated: true,
    recipientScopeValid: true,
    consumedNonces: new Set(),
    communicationPermissionGranted: true,
    ...overrides,
  };
}

describe('NEXUS Economic Message Protocol (SFF3-039)', () => {
  it('produces deterministic payload commitments', () => {
    const payload = {
      payloadSchema: 'sunrey.sff3.emp.text-message.v1' as const,
      bodyUtf8: 'test',
      attachmentRefs: [] as const,
    };
    const a = empPayloadCommitmentId(payload);
    const b = empPayloadCommitmentId(payload);
    assert.equal(a, b);
    assert.ok(a.length >= 32);
  });

  it('rejects reserved message types for executable behavior', () => {
    assert.equal(defaultEmpSchemaRegistry.mayTriggerExecutableBehavior('PAYMENT_QUOTE'), false);
    assert.equal(defaultEmpSchemaRegistry.mayTriggerExecutableBehavior('PAYMENT_REQUEST'), true);
  });

  it('validates text message without revealing payload to relay metadata', () => {
    const payload = {
      payloadSchema: 'sunrey.sff3.emp.text-message.v1' as const,
      bodyUtf8: 'Hello via NEXUS EMP',
      attachmentRefs: [] as const,
    };
    const result = defaultEmpValidationEngine.validateEnvelope(FIXTURE_TEXT_MESSAGE, ctx(), payload);
    assert.equal(result.ok, true);
    assert.equal(FIXTURE_TEXT_MESSAGE.encryptedPayload.ciphertextRef.startsWith('cipher:'), true);
  });

  it('blocks payment request translation without explicit authorization', () => {
    const decrypted: EmpPaymentRequestPayload = {
      payloadSchema: 'sunrey.sff3.emp.payment-request.v1',
      requestingPartyRef: 'identity:merchant-verified',
      amount: { kind: 'MONEY_MINOR_UNITS', currency: 'USD', minorUnits: '4999' },
      permittedDestinationRef: 'account:merchant-settlement',
      invoiceRef: null,
      paymentPurpose: 'POS purchase',
      supportingEvidenceRefs: [],
      expiresAt: EMP_FIXTURE_EXPIRES,
    };
    const translation = translateEconomicMessageToActionIntent({
      envelope: FIXTURE_PAYMENT_REQUEST,
      decryptedPayload: decrypted,
      explicitUserAuthorizationRef: null,
    });
    assert.equal(translation.ok, false);
    if (!translation.ok) {
      assert.equal(translation.code, 'EXPLICIT_AUTHORIZATION_REQUIRED');
    }
  });

  it('runs simulation scenarios A–L', () => {
    const results = runEmpSimulationScenarios();
    const failed = results.filter((r) => !r.passed);
    assert.deepEqual(
      failed.map((f) => f.scenario),
      [],
      `failed scenarios: ${failed.map((f) => `${f.scenario}: ${f.detail}`).join('; ')}`,
    );
  });

  it('rejects unauthorized BTC trading via protocol guard', () => {
    const d = evaluateEmpSovereignAssetFirewall({
      messageType: 'PAYMENT_REQUEST',
      declaredAssetOrCurrency: 'BTC',
      naturalLanguageBody: null,
    });
    assert.equal(d.allowed, false);
  });
});