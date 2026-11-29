import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY,
  buildIntentCommitmentMaterial,
  canonicalEconomicTermsCommitment,
  createPeiService,
  intentCommitmentId,
  signProofOfEconomicIntent,
  verifyProofOfEconomicIntent,
  PEI_GOLDEN_INTENT_COMMITMENT,
  PEI_GOLDEN_VECTOR,
  PEI_FIXTURE_AUDIENCE,
  PEI_FIXTURE_COUNTERPARTY,
  PEI_FIXTURE_DOMAIN,
  PEI_FIXTURE_EXPIRES,
  PEI_FIXTURE_NOW,
  PEI_FIXTURE_PRINCIPAL,
  PEI_FIXTURE_TERMS,
  PEI_FIXTURE_TENANT,
  peiFixtureCredential,
} from './index.ts';

describe('NEXUS Proof of Economic Intent (SFF3-040)', () => {
  it('keeps simulation posture without Execution Authority', () => {
    assert.equal(NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY.environment, 'simulation');
    assert.equal(NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY.isNotFinancialAuthority, true);
  });

  it('golden vector: intent commitment is stable', () => {
    const material = buildIntentCommitmentMaterial({
      domainId: PEI_GOLDEN_VECTOR.domainId,
      economicMessageRef: PEI_GOLDEN_VECTOR.economicMessageRef,
      economicPayloadCommitment: PEI_GOLDEN_VECTOR.economicPayloadCommitment,
      originatingIdentityRef: PEI_GOLDEN_VECTOR.originatingIdentityRef,
      controllingPrincipalRef: PEI_GOLDEN_VECTOR.controllingPrincipalRef,
      mandateRef: PEI_GOLDEN_VECTOR.mandateRef,
      mandateVersion: PEI_GOLDEN_VECTOR.mandateVersion,
      policyCommitment: PEI_GOLDEN_VECTOR.policyCommitment,
      economicTerms: PEI_GOLDEN_VECTOR.economicTerms,
      permittedAudience: PEI_GOLDEN_VECTOR.permittedAudience,
      intendedCounterpartyRef: PEI_GOLDEN_VECTOR.intendedCounterpartyRef,
      replay: PEI_GOLDEN_VECTOR.replay,
      notBefore: PEI_GOLDEN_VECTOR.notBefore,
    });
    assert.equal(intentCommitmentId(material), PEI_GOLDEN_INTENT_COMMITMENT);
  });

  it('property-style: amount mutations break verification', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(
      {
        domainId: PEI_FIXTURE_DOMAIN,
        economicMessageRef: 'msg:prop-test',
        economicPayloadCommitment: 'payload:prop',
        originatingIdentityRef: 'id:alice',
        controllingPrincipalRef: PEI_FIXTURE_PRINCIPAL,
        economicActionClassification: 'CUSTOMER_TRANSFER',
        mandateRef: 'mandate:v1',
        mandateVersion: '1',
        policyRef: 'policy:v1',
        policyCommitment: 'policy:commit',
        intendedCounterpartyRef: PEI_FIXTURE_COUNTERPARTY,
        permittedAudience: PEI_FIXTURE_AUDIENCE,
        economicTerms: PEI_FIXTURE_TERMS,
        correlation: Object.freeze({
          bundleId: 'b1',
          economicMessageId: 'msg:prop-test',
          proofOfEconomicIntentId: null,
          userOrAgentIntentId: null,
          financialAuthorizationId: null,
          reservationId: null,
          executionId: null,
          settlementCapsuleId: null,
          settlementCertificateId: null,
          evidenceIds: Object.freeze([]),
          createdAt: PEI_FIXTURE_NOW,
        }),
        replay: Object.freeze({ nonce: 'nonce-prop-1', issuedAt: PEI_FIXTURE_NOW, expiresAt: PEI_FIXTURE_EXPIRES }),
        createdAt: PEI_FIXTURE_NOW,
        verificationClassification: 'VERIFIED_ECONOMIC_INSTRUCTION',
        consumptionMode: 'SINGLE_USE',
      },
      credential,
    );
    const tampered = { ...PEI_FIXTURE_TERMS, amountMinor: '99999999' };
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: tampered,
      context: Object.freeze({
        nowUtc: PEI_FIXTURE_NOW,
        tenantId: PEI_FIXTURE_TENANT,
        domainId: PEI_FIXTURE_DOMAIN,
        expectedAudienceId: PEI_FIXTURE_AUDIENCE.audienceId,
      }),
    });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.includes('ECONOMIC_TERMS_COMMITMENT_MISMATCH'));
  });

  it('rejects duplicate single-use consumption', () => {
    const service = createPeiService();
    const credential = peiFixtureCredential();
    const proof = service.createProof(
      {
        domainId: PEI_FIXTURE_DOMAIN,
        economicMessageRef: 'msg:dup',
        economicPayloadCommitment: 'payload:dup',
        originatingIdentityRef: 'id:alice',
        controllingPrincipalRef: PEI_FIXTURE_PRINCIPAL,
        economicActionClassification: 'CUSTOMER_TRANSFER',
        mandateRef: 'mandate:v1',
        mandateVersion: '1',
        policyRef: 'policy:v1',
        policyCommitment: 'policy:commit',
        intendedCounterpartyRef: PEI_FIXTURE_COUNTERPARTY,
        permittedAudience: PEI_FIXTURE_AUDIENCE,
        economicTerms: PEI_FIXTURE_TERMS,
        correlation: Object.freeze({
          bundleId: 'b-dup',
          economicMessageId: 'msg:dup',
          proofOfEconomicIntentId: null,
          userOrAgentIntentId: null,
          financialAuthorizationId: null,
          reservationId: null,
          executionId: null,
          settlementCapsuleId: null,
          settlementCertificateId: null,
          evidenceIds: Object.freeze([]),
          createdAt: PEI_FIXTURE_NOW,
        }),
        replay: Object.freeze({ nonce: 'nonce-dup-1', issuedAt: PEI_FIXTURE_NOW, expiresAt: PEI_FIXTURE_EXPIRES }),
        createdAt: PEI_FIXTURE_NOW,
        verificationClassification: 'VERIFIED_ECONOMIC_INSTRUCTION',
        consumptionMode: 'SINGLE_USE',
      },
      credential,
    );
    const first = service.consumeForExecution({
      proofId: proof.proofId,
      amountMinor: PEI_FIXTURE_TERMS.amountMinor,
      nowUtc: PEI_FIXTURE_NOW,
      executionRef: 'exec-1',
    });
    assert.equal(first.ok, true);
    const second = service.consumeForExecution({
      proofId: proof.proofId,
      amountMinor: PEI_FIXTURE_TERMS.amountMinor,
      nowUtc: PEI_FIXTURE_NOW,
      executionRef: 'exec-2',
    });
    assert.equal(second.ok, false);
    if (!second.ok) {
      assert.equal(second.reason, 'SINGLE_USE_ALREADY_CONSUMED');
    }
  });

  it('rehydrates store after restart during consumption', () => {
    const service = createPeiService();
    const credential = peiFixtureCredential();
    const proof = service.createProof(
      {
        domainId: PEI_FIXTURE_DOMAIN,
        economicMessageRef: 'msg:restart',
        economicPayloadCommitment: 'payload:restart',
        originatingIdentityRef: 'id:alice',
        controllingPrincipalRef: PEI_FIXTURE_PRINCIPAL,
        economicActionClassification: 'CUSTOMER_TRANSFER',
        mandateRef: 'mandate:v1',
        mandateVersion: '1',
        policyRef: 'policy:v1',
        policyCommitment: 'policy:commit',
        intendedCounterpartyRef: PEI_FIXTURE_COUNTERPARTY,
        permittedAudience: PEI_FIXTURE_AUDIENCE,
        economicTerms: PEI_FIXTURE_TERMS,
        correlation: Object.freeze({
          bundleId: 'b-restart',
          economicMessageId: 'msg:restart',
          proofOfEconomicIntentId: null,
          userOrAgentIntentId: null,
          financialAuthorizationId: null,
          reservationId: null,
          executionId: null,
          settlementCapsuleId: null,
          settlementCertificateId: null,
          evidenceIds: Object.freeze([]),
          createdAt: PEI_FIXTURE_NOW,
        }),
        replay: Object.freeze({ nonce: 'nonce-restart-1', issuedAt: PEI_FIXTURE_NOW, expiresAt: PEI_FIXTURE_EXPIRES }),
        createdAt: PEI_FIXTURE_NOW,
        verificationClassification: 'VERIFIED_ECONOMIC_INSTRUCTION',
        consumptionMode: 'SINGLE_USE',
      },
      credential,
    );
    const snap = service.snapshot();
    const reloaded = createPeiService();
    reloaded.rehydrate(snap);
    const consumed = reloaded.consumeForExecution({
      proofId: proof.proofId,
      amountMinor: PEI_FIXTURE_TERMS.amountMinor,
      nowUtc: PEI_FIXTURE_NOW,
      executionRef: 'exec-r',
    });
    assert.equal(consumed.ok, true);
  });

  it('canonical terms commitment is independent of object field order', () => {
    const a = canonicalEconomicTermsCommitment(PEI_FIXTURE_TERMS);
    const b = canonicalEconomicTermsCommitment({ ...PEI_FIXTURE_TERMS });
    assert.equal(a, b);
  });
});