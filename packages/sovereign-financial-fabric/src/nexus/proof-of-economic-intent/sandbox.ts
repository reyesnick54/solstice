/**
 * Integrated sandbox orchestration — NEXUS PEI never issues Execution Authority.
 */

import type { ActionIntent } from '@solstice/permissions';

import { bindPeiToEscSlot, correlateEconomicEvidence } from './integration.ts';
import { buildInvoiceMessage, buildSettlementReceiptMessage } from './nexus-message.ts';
import { createPeiService } from './service.ts';
import {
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
} from './fixtures.ts';
import type { PeiVerificationContext, ProofOfEconomicIntent } from './types.ts';

export type SandboxEvidenceVault = {
  seal(kind: string, payload: unknown): { readonly evidenceId: string };
  list(): ReadonlyArray<{ readonly kind: string }>;
};

export type SandboxKernel = {
  submit(intent: ActionIntent): { readonly status: string; readonly executionAuthority: unknown };
};

export type SandboxEscPort = {
  createFromPei(input: {
    readonly proof: ProofOfEconomicIntent;
    readonly actionIntentId: string;
    readonly economicIntentCommitment: string;
  }): { readonly capsuleId: string; readonly capsuleCommitmentId: string };
  reserveFunds(capsuleId: string): { readonly reservationId: string };
  executeSimulated(capsuleId: string, executionAuthorityDigest: string): { readonly executedAt: string };
};

export type SandboxAtlasPort = {
  verifySpendability(input: { readonly amountMinor: string }): { readonly eligible: boolean };
  issueSettlementCertificate(capsuleCommitmentId: string): { readonly certificateRef: string };
};

export type PeiSandboxRunResult = {
  readonly invoiceMessageId: string;
  readonly proofId: string;
  readonly actionIntentId: string;
  readonly kernelStatus: string;
  readonly capsuleId: string;
  readonly reservationId: string;
  readonly certificateRef: string;
  readonly receiptMessageId: string;
  readonly correlation: string;
  readonly nexusMayNotExecute: true;
};

export function runPeiIntegratedSandbox(input: {
  readonly evidence: SandboxEvidenceVault;
  readonly kernel: SandboxKernel;
  readonly esc: SandboxEscPort;
  readonly atlas: SandboxAtlasPort;
  readonly nowUtc?: string;
}): PeiSandboxRunResult {
  const now = input.nowUtc ?? PEI_FIXTURE_NOW;
  const service = createPeiService(input.evidence);
  const credential = peiFixtureCredential();

  const invoice = buildInvoiceMessage({
    messageId: 'msg:inv-sandbox-2026-0315',
    senderIdentityRef: PEI_FIXTURE_COUNTERPARTY,
    recipientIdentityRef: PEI_FIXTURE_IDENTITY,
    issuedAt: now,
    invoicePayloadUtf8: PEI_FIXTURE_INVOICE_PAYLOAD,
    hidingSalt: PEI_FIXTURE_HIDING_SALT,
    terms: PEI_FIXTURE_TERMS,
  });

  const proof = service.createProof(
    {
      domainId: PEI_FIXTURE_DOMAIN,
      economicMessageRef: invoice.messageId,
      economicPayloadCommitment: invoice.bodyCommitmentId,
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
        bundleId: 'corr:sandbox-001',
        economicMessageId: invoice.messageId,
        proofOfEconomicIntentId: null,
        userOrAgentIntentId: null,
        financialAuthorizationId: null,
        reservationId: null,
        executionId: null,
        settlementCapsuleId: null,
        settlementCertificateId: null,
        evidenceIds: Object.freeze([]),
        createdAt: now,
      }),
      replay: Object.freeze({
        nonce: 'pei-sandbox-nonce-001',
        issuedAt: now,
        expiresAt: PEI_FIXTURE_EXPIRES,
      }),
      createdAt: now,
      evidenceRefs: Object.freeze([]),
      verificationClassification: 'VERIFIED_ECONOMIC_INSTRUCTION',
      consumptionMode: 'SINGLE_USE',
    },
    credential,
  );

  const ctx: PeiVerificationContext = Object.freeze({
    nowUtc: now,
    tenantId: PEI_FIXTURE_TENANT,
    domainId: PEI_FIXTURE_DOMAIN,
    expectedAudienceId: PEI_FIXTURE_AUDIENCE.audienceId,
    economicMessageBodyCommitment: invoice.bodyCommitmentId,
    mandateActive: true,
    signerAuthorized: true,
    nonceRegistry: new Map([[proof.replay.nonce, proof.proofId]]),
  });

  const translated = service.translateToActionIntent({
    proof,
    economicTerms: PEI_FIXTURE_TERMS,
    credential,
    context: ctx,
    actorId: PEI_FIXTURE_PRINCIPAL,
    requestedAt: now,
  });
  if (!translated.ok) {
    throw new Error(`translation failed: ${translated.reasons.join(',')}`);
  }

  const spend = input.atlas.verifySpendability({ amountMinor: PEI_FIXTURE_TERMS.amountMinor });
  if (!spend.eligible) {
    throw new Error('atlas spendability rejected');
  }

  const kernelDecision = input.kernel.submit(translated.candidateIntent);
  const eaDigest =
    kernelDecision.executionAuthority !== null && typeof kernelDecision.executionAuthority === 'object'
      ? 'ea-digest-present'
      : 'ea-none';

  const escSlot = bindPeiToEscSlot(proof);
  void escSlot;

  const capsule = input.esc.createFromPei({
    proof,
    actionIntentId: translated.candidateIntent.id,
    economicIntentCommitment: proof.intentCommitmentId,
  });

  const consumed = service.consumeForExecution({
    proofId: proof.proofId,
    amountMinor: PEI_FIXTURE_TERMS.amountMinor,
    nowUtc: now,
    executionRef: capsule.capsuleId,
  });
  if (!consumed.ok) {
    throw new Error(`consumption failed: ${consumed.reason}`);
  }

  const reservation = input.esc.reserveFunds(capsule.capsuleId);
  input.esc.executeSimulated(capsule.capsuleId, eaDigest);
  const certificate = input.atlas.issueSettlementCertificate(capsule.capsuleCommitmentId);

  const receipt = buildSettlementReceiptMessage({
    messageId: 'msg:receipt-sandbox-2026-0315',
    senderIdentityRef: PEI_FIXTURE_IDENTITY,
    recipientIdentityRef: PEI_FIXTURE_COUNTERPARTY,
    issuedAt: now,
    settlementDigest: certificate.certificateRef,
  });

  return Object.freeze({
    invoiceMessageId: invoice.messageId,
    proofId: proof.proofId,
    actionIntentId: translated.candidateIntent.id,
    kernelStatus: kernelDecision.status,
    capsuleId: capsule.capsuleId,
    reservationId: reservation.reservationId,
    certificateRef: certificate.certificateRef,
    receiptMessageId: receipt.messageId,
    correlation: correlateEconomicEvidence({
      economicMessageId: invoice.messageId,
      proofOfEconomicIntentId: proof.proofId,
      actionIntentId: translated.candidateIntent.id,
      executionAuthorityDigest: eaDigest === 'ea-none' ? null : eaDigest,
      settlementCapsuleId: capsule.capsuleId,
      settlementCertificateId: certificate.certificateRef,
    }),
    nexusMayNotExecute: true,
  });
}