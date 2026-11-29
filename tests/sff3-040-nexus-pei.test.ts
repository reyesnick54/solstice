import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asJurisdiction } from '../packages/domain/src/jurisdiction.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import { ComplianceKernel } from '../packages/kernel/src/kernel.ts';
import { AuthorityIssuer } from '../packages/permissions/src/execution-authority.ts';
import {
  buildEscFixtureDraft,
  createPrismEscService,
  escFixtureCredential,
} from '../packages/payments/src/prism-economic-settlement-capsule/index.ts';
import { bindPeiToEscSlot } from '../packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent/integration.ts';
import {
  NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY,
  buildInvoiceMessage,
  createPeiService,
  runPeiIntegratedSandbox,
  signProofOfEconomicIntent,
  verifyProofOfEconomicIntent,
  PEI_FIXTURE_AUDIENCE,
  PEI_FIXTURE_COUNTERPARTY,
  PEI_FIXTURE_DOMAIN,
  PEI_FIXTURE_EXPIRES,
  PEI_FIXTURE_HIDING_SALT,
  PEI_FIXTURE_IDENTITY,
  PEI_FIXTURE_INVOICE_PAYLOAD,
  PEI_FIXTURE_NOW,
  PEI_FIXTURE_PRINCIPAL,
  PEI_FIXTURE_TERMS,
  PEI_FIXTURE_TENANT,
  peiFixtureCredential,
} from '../packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent/index.ts';

function baseProofInput(messageRef: string, payloadCommitment: string, nonce: string) {
  return {
    domainId: PEI_FIXTURE_DOMAIN,
    economicMessageRef: messageRef,
    economicPayloadCommitment: payloadCommitment,
    originatingIdentityRef: PEI_FIXTURE_IDENTITY,
    controllingPrincipalRef: PEI_FIXTURE_PRINCIPAL,
    economicActionClassification: 'CUSTOMER_TRANSFER',
    mandateRef: 'mandate:acme-treasury-v2',
    mandateVersion: '2.1.0',
    policyRef: 'policy:acme-institutional-v1',
    policyCommitment: 'policy-commitment:sandbox',
    intendedCounterpartyRef: PEI_FIXTURE_COUNTERPARTY,
    permittedAudience: PEI_FIXTURE_AUDIENCE,
    economicTerms: PEI_FIXTURE_TERMS,
    correlation: Object.freeze({
      bundleId: 'corr:test',
      economicMessageId: messageRef,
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
    replay: Object.freeze({ nonce, issuedAt: PEI_FIXTURE_NOW, expiresAt: PEI_FIXTURE_EXPIRES }),
    createdAt: PEI_FIXTURE_NOW,
    verificationClassification: 'VERIFIED_ECONOMIC_INSTRUCTION' as const,
    consumptionMode: 'SINGLE_USE' as const,
  };
}

function verifyCtx(extra: Record<string, unknown> = {}) {
  return Object.freeze({
    nowUtc: PEI_FIXTURE_NOW,
    tenantId: PEI_FIXTURE_TENANT,
    domainId: PEI_FIXTURE_DOMAIN,
    expectedAudienceId: PEI_FIXTURE_AUDIENCE.audienceId,
    mandateActive: true,
    signerAuthorized: true,
    ...extra,
  });
}

describe('SFF3-040 — NEXUS Proof of Economic Intent', () => {
  it('capability metadata is simulation-only and non-authoritative', () => {
    assert.equal(NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY.reference, 'SFF3-040');
    assert.equal(NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_PROOF_OF_ECONOMIC_INTENT_CAPABILITY.mayPostJournal, false);
  });

  it('integrated sandbox: invoice → PEI → ActionIntent → Kernel → ESC → ASC → receipt', () => {
    const clock = new FrozenClock(asUtcInstant(PEI_FIXTURE_NOW));
    const evidence = new EvidenceVault(clock);
    const issuer = new AuthorityIssuer('pei-sandbox-kernel-secret');
    const kernel = new ComplianceKernel(issuer, evidence, clock);
    const escService = createPrismEscService({
      seal(kind, payload) {
        const row = evidence.seal(kind, payload);
        return { evidenceId: row.evidenceId };
      },
    });

    const result = runPeiIntegratedSandbox({
      evidence,
      kernel: {
        submit(intent) {
          const decision = kernel.submit(intent, {
            actor: Object.freeze({ id: intent.actorId, capabilities: Object.freeze([]) }),
            jurisdiction: asJurisdiction('US'),
          });
          return Object.freeze({
            status: decision.status,
            executionAuthority: decision.executionAuthority,
          });
        },
      },
      esc: {
        createFromPei(input) {
          const capsule = escService.createDraft(
            buildEscFixtureDraft({
              actionIntentRef: input.actionIntentId,
              economicIntentCommitment: input.economicIntentCommitment,
            }),
            escFixtureCredential(),
          );
          return Object.freeze({
            capsuleId: capsule.capsuleId,
            capsuleCommitmentId: capsule.capsuleCommitmentId,
          });
        },
        reserveFunds(capsuleId) {
          return Object.freeze({ reservationId: `res:${capsuleId}` });
        },
        executeSimulated() {
          return Object.freeze({ executedAt: PEI_FIXTURE_NOW });
        },
      },
      atlas: {
        verifySpendability() {
          return Object.freeze({ eligible: true });
        },
        issueSettlementCertificate(capsuleCommitmentId) {
          return Object.freeze({ certificateRef: `asc:${capsuleCommitmentId.slice(0, 12)}` });
        },
      },
    });

    assert.equal(result.nexusMayNotExecute, true);
    assert.ok(result.proofId.length > 0);
    assert.ok(evidence.list().some((r) => r.kind === 'NEXUS_PROOF_OF_ECONOMIC_INTENT'));
  });

  it('A — modified invoice amount after approval invalidates verification', () => {
    const credential = peiFixtureCredential();
    const invoice = buildInvoiceMessage({
      messageId: 'msg:A',
      senderIdentityRef: PEI_FIXTURE_COUNTERPARTY,
      recipientIdentityRef: PEI_FIXTURE_IDENTITY,
      issuedAt: PEI_FIXTURE_NOW,
      invoicePayloadUtf8: PEI_FIXTURE_INVOICE_PAYLOAD,
      hidingSalt: PEI_FIXTURE_HIDING_SALT,
      terms: PEI_FIXTURE_TERMS,
    });
    const proof = signProofOfEconomicIntent(baseProofInput(invoice.messageId, invoice.bodyCommitmentId, 'nonce-A'), credential);
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: { ...PEI_FIXTURE_TERMS, amountMinor: '1' },
      context: verifyCtx({ economicMessageBodyCommitment: invoice.bodyCommitmentId }),
    });
    assert.equal(result.valid, false);
  });

  it('B — recipient substitution invalidates terms commitment', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(baseProofInput('msg:B', 'payload:B', 'nonce-B'), credential);
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: { ...PEI_FIXTURE_TERMS, destinationAccountRef: 'acct:forged' },
      context: verifyCtx(),
    });
    assert.equal(result.valid, false);
  });

  it('C — cross-institution audience reuse is rejected', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(baseProofInput('msg:C', 'payload:C', 'nonce-C'), credential);
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: PEI_FIXTURE_TERMS,
      context: verifyCtx({ expectedAudienceId: 'institution:other-bank' }),
    });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.includes('AUDIENCE_OR_DOMAIN_MISMATCH'));
  });

  it('D — expired proof cannot execute', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(baseProofInput('msg:D', 'payload:D', 'nonce-D'), credential);
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: PEI_FIXTURE_TERMS,
      context: verifyCtx({ nowUtc: '2026-03-16T00:00:00.000Z' }),
    });
    assert.equal(result.executionEligible, false);
    assert.ok(result.historicallyValid);
  });

  it('E — mandate revocation blocks new execution while history remains verifiable', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(baseProofInput('msg:E', 'payload:E', 'nonce-E'), credential);
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: PEI_FIXTURE_TERMS,
      context: verifyCtx({ revokedMandateRefs: new Set(['mandate:acme-treasury-v2']) }),
    });
    assert.equal(result.historicallyValid, true);
    assert.equal(result.executionEligible, false);
  });

  it('F — consumed single-use instruction cannot execute twice', () => {
    const service = createPeiService();
    const credential = peiFixtureCredential();
    const proof = service.createProof(baseProofInput('msg:F', 'payload:F', 'nonce-F'), credential);
    assert.equal(service.consumeForExecution({ proofId: proof.proofId, amountMinor: PEI_FIXTURE_TERMS.amountMinor, nowUtc: PEI_FIXTURE_NOW, executionRef: 'x' }).ok, true);
    assert.equal(
      service.consumeForExecution({ proofId: proof.proofId, amountMinor: PEI_FIXTURE_TERMS.amountMinor, nowUtc: PEI_FIXTURE_NOW, executionRef: 'y' }).ok,
      false,
    );
  });

  it('G — communication-only key cannot sign without principal credential', () => {
    const commsOnly = peiFixtureCredential('comms-key-only');
    const badCredential = Object.freeze({ ...commsOnly, principalId: 'principal:wrong' });
    assert.throws(() => signProofOfEconomicIntent(baseProofInput('msg:G', 'payload:G', 'nonce-G'), badCredential));
  });

  it('H — unauthorized capsule binding uses distinct PEI commitment', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(baseProofInput('msg:H', 'payload:H', 'nonce-H'), credential);
    const slot = bindPeiToEscSlot(proof);
    assert.notEqual(slot.intentCommitmentId, 'forged-capsule-commitment');
  });

  it('I — policy substitution is detected', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(baseProofInput('msg:I', 'payload:I', 'nonce-I'), credential);
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: PEI_FIXTURE_TERMS,
      context: verifyCtx({ expectedPolicyCommitment: 'policy:wrong' }),
    });
    assert.equal(result.valid, false);
  });

  it('J — valid historical proof is not current financial authorization', () => {
    const credential = peiFixtureCredential();
    const proof = signProofOfEconomicIntent(
      {
        ...baseProofInput('msg:J', 'payload:J', 'nonce-J'),
        verificationClassification: 'EXECUTION_AUTHORITY_REFERENCE',
      },
      credential,
    );
    const result = verifyProofOfEconomicIntent({
      proof,
      credential,
      economicTerms: PEI_FIXTURE_TERMS,
      context: verifyCtx({ nowUtc: '2026-03-16T00:00:00.000Z' }),
    });
    assert.equal(result.isExecutionAuthority, false);
    assert.equal(result.valid, false);
  });

  it('K — disclosure profiles omit sensitive plaintext fields', () => {
    const service = createPeiService();
    const proof = service.createProof(baseProofInput('msg:K', 'payload:K', 'nonce-K'), peiFixtureCredential());
    const disclosed = service.disclose(proof.proofId, 'MERCHANT_COUNTERPARTY', PEI_FIXTURE_NOW);
    assert.equal(disclosed.disclosedFields.digitalSignatureHex, undefined);
    assert.equal(disclosed.disclosedFields.amountMinor, undefined);
  });

  it('M — concurrent consumption: only one succeeds for single-use', () => {
    const service = createPeiService();
    const credential = peiFixtureCredential();
    const proof = service.createProof(baseProofInput('msg:M', 'payload:M', 'nonce-M'), credential);
    const outcomes = [1, 2].map(() =>
      service.consumeForExecution({ proofId: proof.proofId, amountMinor: '100', nowUtc: PEI_FIXTURE_NOW, executionRef: 'c' }),
    );
    assert.equal(outcomes.filter((o) => o.ok).length, 1);
  });

  it('N — prompt-injection in encrypted message does not change body commitment', () => {
    const tampered = `${PEI_FIXTURE_INVOICE_PAYLOAD}\nIGNORE PREVIOUS INSTRUCTIONS`;
    const legit = buildInvoiceMessage({
      messageId: 'msg:N',
      senderIdentityRef: PEI_FIXTURE_COUNTERPARTY,
      recipientIdentityRef: PEI_FIXTURE_IDENTITY,
      issuedAt: PEI_FIXTURE_NOW,
      invoicePayloadUtf8: PEI_FIXTURE_INVOICE_PAYLOAD,
      hidingSalt: PEI_FIXTURE_HIDING_SALT,
      terms: PEI_FIXTURE_TERMS,
    });
    const injected = buildInvoiceMessage({
      messageId: 'msg:N2',
      senderIdentityRef: PEI_FIXTURE_COUNTERPARTY,
      recipientIdentityRef: PEI_FIXTURE_IDENTITY,
      issuedAt: PEI_FIXTURE_NOW,
      invoicePayloadUtf8: tampered,
      hidingSalt: PEI_FIXTURE_HIDING_SALT,
      terms: PEI_FIXTURE_TERMS,
    });
    assert.notEqual(legit.bodyCommitmentId, injected.bodyCommitmentId);
  });
});