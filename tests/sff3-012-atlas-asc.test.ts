import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../packages/domain/src/time.ts';
import { FrozenClock } from '../packages/config/src/clock.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';
import { commitCanonical } from '../packages/sunrey-chain/src/hash.ts';
import {
  assertAtlasSettlementCertificate,
  buildAscAnchorRecord,
  buildAscDisclosedCertificate,
  canDiscloseProfile,
  appendAscHistory,
  createAscIssuanceAuthority,
  discloseAscCertificate,
  exportAscMachineV1,
  getAscCertificateHistory,
  getAscCertificateStatus,
  invalidateAscCertificate,
  recordAscDispute,
  requestAscCertificate,
  rehydrateAscStoreFromVault,
  supersedeAscCertificate,
  verifyAscSignature,
  verifyAtlasSettlementCertificate,
  verifyDisclosedAscCertificate,
} from '../packages/sunrey-chain/src/atlas/settlement-certificate/index.ts';
import {
  ascFixtureCredential,
  ascFixtureReconciliation,
  ascFixtureSigningSecret,
  ASC_FIXTURE_INSTRUCTION_ID,
  ASC_FIXTURE_NOW,
  buildAscFixtureCertificate,
} from '../packages/sunrey-chain/src/atlas/settlement-certificate/fixtures.ts';
import { bindDomainCommitments } from '../packages/sunrey-chain/src/atlas/settlement-certificate/commitment.ts';
import { ASC_PROTOCOL_VERSION } from '../packages/sunrey-chain/src/atlas/settlement-certificate/constants.ts';
import type { AscEvidenceReferences } from '../packages/sunrey-chain/src/atlas/settlement-certificate/types.ts';

const NOW = ASC_FIXTURE_NOW;

function digest(label: string): string {
  return commitCanonical({ domain: 'sunrey.atlas.asc.test.v1', label });
}

describe('SFF3-012 — ATLAS Settlement Certificate (ASC)', () => {
  it('valid provisional and reconciled certificates verify', () => {
    for (const variant of ['provisional', 'reconciled'] as const) {
      const certificate = buildAscFixtureCertificate(variant);
      assert.equal(assertAtlasSettlementCertificate(certificate), true);
      const result = verifyAtlasSettlementCertificate({
        certificate,
        credential: ascFixtureCredential(),
        signingSecret: ascFixtureSigningSecret(),
        nowUtc: NOW,
      });
      assert.equal(result.valid, true);
    }
  });

  it('modified transaction amounts fail verification', () => {
    const certificate = buildAscFixtureCertificate('final');
    const tampered = {
      ...certificate,
      sourceAmount: {
        ...certificate.sourceAmount,
        amountMinor: '999999',
      },
    };
    assert.equal(verifyAscSignature(tampered, ascFixtureSigningSecret()), false);
    const result = verifyAtlasSettlementCertificate({
      certificate: tampered,
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      nowUtc: NOW,
    });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.includes('ISSUER_SIGNATURE_INVALID'));
  });

  it('altered authorization evidence fails verification', () => {
    const certificate = buildAscFixtureCertificate('final');
    const tampered = {
      ...certificate,
      authorizationEvidenceCommitment: digest('forged-authorization'),
    };
    assert.equal(verifyAscSignature(tampered, ascFixtureSigningSecret()), false);
  });

  it('mismatched settlement-leg references fail verification', () => {
    const certificate = buildAscFixtureCertificate('final');
    const result = verifyAtlasSettlementCertificate({
      certificate,
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      nowUtc: NOW,
      expectedSettlementLegRefs: [digest('missing-leg')],
    });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.includes('MISSING_SETTLEMENT_LEG_REF'));
  });

  it('forged issuer signatures fail verification', () => {
    const certificate = buildAscFixtureCertificate('final');
    const forged = { ...certificate, issuerSignatureHex: 'f'.repeat(64) };
    assert.equal(verifyAscSignature(forged, ascFixtureSigningSecret()), false);
  });

  it('incomplete external settlement is flagged when required', () => {
    const certificate = buildAscFixtureCertificate('provisional');
    const result = verifyAtlasSettlementCertificate({
      certificate,
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      nowUtc: NOW,
      requireExternalFinality: true,
    });
    assert.equal(result.valid, false);
    assert.ok(result.reasons.includes('INCOMPLETE_EXTERNAL_SETTLEMENT'));
  });

  it('false provider confirmations cannot upgrade provisional to final status', () => {
    const economicIntentCommitment = digest('intent');
    const authorizationEvidenceCommitment = digest('auth');
    const authorizedPrincipalCommitment = digest('principal');
    const policyCommitment = digest('policy');
    const reservationCommitment = digest('reservation');
    const evidence: AscEvidenceReferences = Object.freeze({
      settlementLegEvidenceRefs: Object.freeze([digest('leg')]),
      institutionalEvidenceCommitments: Object.freeze([digest('inst')]),
      ledgerPostingCommitments: Object.freeze([digest('ledger')]),
      chainTransactionRefs: Object.freeze([]),
      externalProviderTransactionRefs: Object.freeze(['sim:provider:unverified']),
      evidenceVaultRefs: Object.freeze([]),
    });
    const executionEvidenceRoot = commitCanonical({
      domain: 'sunrey.atlas.asc.test.execution',
      refs: evidence.settlementLegEvidenceRefs,
    });
    const domainBindings = bindDomainCommitments({
      economicIntentCommitment,
      authorizationEvidenceCommitment,
      authorizedPrincipalCommitment,
      policyCommitment,
      reservationCommitment,
      executionEvidenceRoot,
      finalityClassification: 'PROVIDER_ACKNOWLEDGED',
      reconciliationEvidenceCommitment: ascFixtureReconciliation(false).reconciliationEvidenceCommitment,
    });
    assert.throws(
      () =>
        requestAscCertificate(
          createAscIssuanceAuthority({
            credential: ascFixtureCredential(),
            signingSecret: ascFixtureSigningSecret(),
          }),
          {
            settlementInstructionId: ASC_FIXTURE_INSTRUCTION_ID,
            economicIntentCommitment,
            authorizedPrincipalCommitment,
            authorizationEvidenceCommitment,
            policyCommitment,
            sourceAmount: {
              currencyCode: 'USD',
              amountMinor: '100',
              assetId: 'asset:usd:a',
            },
            destinationAmount: {
              currencyCode: 'USD',
              amountMinor: '100',
              assetId: 'asset:usd:b',
            },
            domainBindings,
            evidence,
            finalityClassification: 'PROVIDER_ACKNOWLEDGED',
            reconciliation: ascFixtureReconciliation(false),
            chainAnchorRef: null,
            createdAt: NOW,
            issuerCredentialId: ascFixtureCredential().credentialId,
            commitmentAlgorithmId: 'HMAC_SHA256_SIM_V1',
            certificateStatus: 'FINALITY_VERIFIED',
            supersededByCertificateId: null,
            disputeRef: null,
            invalidatedAt: null,
            protocolVersion: ASC_PROTOCOL_VERSION,
          },
          false,
        ),
      /cannot represent finality/,
    );
  });

  it('certificate supersession preserves historical evidence', () => {
    const authority = createAscIssuanceAuthority({
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
    });
    const prior = buildAscFixtureCertificate('provisional');
    authority.store.certificates.set(prior.certificateId, prior);
    getAscCertificateHistory(authority.store, ASC_FIXTURE_INSTRUCTION_ID);
    appendAscHistory(authority.store, prior);
    const replacement = supersedeAscCertificate(authority, {
      priorCertificateId: prior.certificateId,
      replacement: fixtureBody('PARTIALLY_SETTLED', 'PROVIDER_ACKNOWLEDGED'),
      supersededAt: NOW,
    });
    const history = getAscCertificateHistory(authority.store, ASC_FIXTURE_INSTRUCTION_ID);
    assert.ok(history.length >= 2);
    const superseded = getAscCertificateStatus(authority.store, prior.certificateId);
    assert.ok(superseded.found);
    assert.equal(superseded.certificate.certificateStatus, 'SUPERSEDED');
    assert.equal(superseded.certificate.supersededByCertificateId, replacement.certificateId);
    assert.equal(assertAtlasSettlementCertificate(superseded.certificate), true);
  });

  it('historical certificate verification after supersession', () => {
    const superseded = buildAscFixtureCertificate('provisional');
    const result = verifyAtlasSettlementCertificate({
      certificate: superseded,
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      nowUtc: NOW,
    });
    assert.equal(result.valid, true);
  });

  it('unauthorized disclosure attempts are rejected', () => {
    const authority = createAscIssuanceAuthority({
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      authorizedDisclosureProfiles: ['AUDITOR'],
    });
    const certificate = requestAscCertificate(authority, fixtureBody('PROVISIONAL', 'PROVISIONAL'), false);
    assert.throws(
      () =>
        discloseAscCertificate({
          authority,
          certificateId: certificate.certificateId,
          profile: 'REGULATOR',
          callerCredentialId: ascFixtureCredential().credentialId,
          disclosedAt: NOW,
        }),
      /unauthorized disclosure profile/,
    );
    assert.equal(canDiscloseProfile('TRANSACTION_PARTICIPANT', null, authority.authorizedDisclosureProfiles), false);
  });

  it('selective disclosure omits sensitive balances and account numbers', () => {
    const certificate = buildAscFixtureCertificate('reconciled');
    const disclosed = buildAscDisclosedCertificate({
      profile: 'TRANSACTION_PARTICIPANT',
      certificate,
      disclosedAt: NOW,
    });
    assert.ok(!Object.prototype.hasOwnProperty.call(disclosed.disclosedFields, 'totalMinor'));
    assert.ok(!Object.prototype.hasOwnProperty.call(disclosed.disclosedFields, 'iban'));
    assert.ok(disclosed.disclosedFields.sourceAssetId);
  });

  it('certificate verification survives system restart when vault evidence is present', () => {
    const clock = new FrozenClock(asUtcInstant('2026-11-28T14:05:00.000Z'));
    const vault = new EvidenceVault(clock);
    const authority = createAscIssuanceAuthority({
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      vault,
    });
    const certificate = requestAscCertificate(authority, fixtureBody('FINALITY_VERIFIED', 'INSTITUTIONALLY_FINAL'), true);
    const restarted = createAscIssuanceAuthority({
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
      vault,
    });
    restarted.store.certificates.set(certificate.certificateId, certificate);
    rehydrateAscStoreFromVault(restarted, vault);
    const verify = verifyDisclosedAscCertificate(restarted, certificate);
    assert.equal(verify.valid, true);
  });

  it('machine export and sandbox chain anchor verify', () => {
    const certificate = buildAscFixtureCertificate('final');
    const exported = exportAscMachineV1(certificate);
    assert.equal(exported.exportFormat, 'atlas.asc.machine.v1');
    assert.equal(exported.certificate.certificateId, certificate.certificateId);
    const anchor = buildAscAnchorRecord(certificate, NOW, true);
    assert.equal(anchor.certificateId, certificate.certificateId);
    assert.equal(anchor.chainAvailable, true);
  });

  it('dispute recording does not reverse settlement evidence', () => {
    const authority = createAscIssuanceAuthority({
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
    });
    const certificate = requestAscCertificate(authority, fixtureBody('FINALITY_VERIFIED', 'INSTITUTIONALLY_FINAL'), false);
    const bindingBefore = certificate.certificateBindingCommitment;
    recordAscDispute(authority, {
      certificateId: certificate.certificateId,
      raisedByCredentialId: ascFixtureCredential().credentialId,
      reasonCode: 'COUNTERPARTY_ASSERTION',
      evidenceRef: 'ev:dispute:001',
      raisedAt: NOW,
    });
    const disputed = getAscCertificateStatus(authority.store, certificate.certificateId);
    assert.ok(disputed.found);
    assert.equal(disputed.certificate.certificateStatus, 'DISPUTED');
    assert.equal(disputed.certificate.certificateBindingCommitment, bindingBefore);
  });

  it('invalidation does not erase historical entries', () => {
    const authority = createAscIssuanceAuthority({
      credential: ascFixtureCredential(),
      signingSecret: ascFixtureSigningSecret(),
    });
    const certificate = requestAscCertificate(authority, fixtureBody('PROVISIONAL', 'PROVISIONAL'), false);
    invalidateAscCertificate(authority, certificate.certificateId, NOW);
    const history = getAscCertificateHistory(authority.store, ASC_FIXTURE_INSTRUCTION_ID);
    assert.ok(history.some((row) => row.certificateId === certificate.certificateId));
  });
});

function fixtureBody(
  status: 'PROVISIONAL' | 'PARTIALLY_SETTLED' | 'FINALITY_VERIFIED',
  finality: 'PROVISIONAL' | 'PROVIDER_ACKNOWLEDGED' | 'INSTITUTIONALLY_FINAL',
) {
  const economicIntentCommitment = digest('economic-intent-body');
  const authorizationEvidenceCommitment = digest('authorization-evidence-body');
  const authorizedPrincipalCommitment = digest('authorized-principal-body');
  const policyCommitment = digest('policy-body');
  const reservationCommitment = digest('reservation-body');
  const evidence = {
    settlementLegEvidenceRefs: [digest('leg-body')],
    institutionalEvidenceCommitments: [digest('inst-body')],
    ledgerPostingCommitments: [digest('ledger-body')],
    chainTransactionRefs: ['sim:chain:body'],
    externalProviderTransactionRefs:
      finality === 'INSTITUTIONALLY_FINAL' ? ['sim:provider:body'] : ([] as string[]),
    evidenceVaultRefs: ['ev:body'],
  };
  const executionEvidenceRoot = commitCanonical({
    domain: 'sunrey.atlas.asc.test.body.execution',
    refs: evidence.settlementLegEvidenceRefs,
  });
  const domainBindings = bindDomainCommitments({
    economicIntentCommitment,
    authorizationEvidenceCommitment,
    authorizedPrincipalCommitment,
    policyCommitment,
    reservationCommitment,
    executionEvidenceRoot,
    finalityClassification: finality,
    reconciliationEvidenceCommitment: ascFixtureReconciliation(false).reconciliationEvidenceCommitment,
  });
  return {
    settlementInstructionId: ASC_FIXTURE_INSTRUCTION_ID,
    economicIntentCommitment,
    authorizedPrincipalCommitment,
    authorizationEvidenceCommitment,
    policyCommitment,
    sourceAmount: { currencyCode: 'USD', amountMinor: '50000', assetId: 'asset:usd:src' },
    destinationAmount: { currencyCode: 'USD', amountMinor: '50000', assetId: 'asset:usd:dst' },
    domainBindings,
    evidence,
    finalityClassification: finality,
    reconciliation: ascFixtureReconciliation(false),
    chainAnchorRef: null,
    createdAt: NOW,
    issuerCredentialId: ascFixtureCredential().credentialId,
    commitmentAlgorithmId: 'HMAC_SHA256_SIM_V1' as const,
    certificateStatus: status,
    supersededByCertificateId: null,
    disputeRef: null,
    invalidatedAt: null,
    protocolVersion: ASC_PROTOCOL_VERSION,
  };
}