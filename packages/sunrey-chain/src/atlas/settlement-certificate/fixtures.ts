import { asUtcInstant } from '../../../../domain/src/time.ts';
import { commitCanonical } from '../../hash.ts';

import { bindDomainCommitments } from './commitment.ts';
import { ASC_PROTOCOL_VERSION } from './constants.ts';
import { signAscCertificate } from './signing.ts';
import type {
  AscEvidenceReferences,
  AscIssuerCredential,
  AscIssuerSigningSecret,
  AscReconciliationEvidence,
  AtlasSettlementCertificate,
} from './types.ts';

export const ASC_FIXTURE_NOW = asUtcInstant('2026-11-28T14:00:00.000Z');
export const ASC_FIXTURE_INSTITUTION = 'inst:simulation-bank-a';
export const ASC_FIXTURE_CREDENTIAL_ID = 'asc-issuer-cred-001';
export const ASC_FIXTURE_INSTRUCTION_ID = 'ssi_fixture_transfer_001';

export const ascFixtureCredential = (): AscIssuerCredential =>
  Object.freeze({
    credentialId: ASC_FIXTURE_CREDENTIAL_ID,
    issuerInstitutionId: ASC_FIXTURE_INSTITUTION,
    publicKeyFingerprint: 'fp:asc-fixture-001',
    issuedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2027-01-01T00:00:00.000Z',
    revokedAt: null,
  });

export const ascFixtureSigningSecret = (): AscIssuerSigningSecret =>
  Object.freeze({
    credentialId: ASC_FIXTURE_CREDENTIAL_ID,
    issuerInstitutionId: ASC_FIXTURE_INSTITUTION,
    secretUtf8: 'asc-fixture-signing-secret',
  });

function digest(label: string): string {
  return commitCanonical({ domain: 'sunrey.atlas.asc.fixture.v1', label });
}

export function ascFixtureEvidence(final = false): AscEvidenceReferences {
  const legA = digest('leg-a');
  const legB = digest('leg-b');
  return Object.freeze({
    settlementLegEvidenceRefs: Object.freeze(final ? [legA, legB] : [legA]),
    institutionalEvidenceCommitments: Object.freeze([digest('inst-evidence')]),
    ledgerPostingCommitments: Object.freeze([digest('ledger-posting')]),
    chainTransactionRefs: Object.freeze(['sim:chain:tx:fixture001']),
    externalProviderTransactionRefs: Object.freeze(final ? ['sim:provider:ack:fixture001'] : []),
    evidenceVaultRefs: Object.freeze(['ev:fixture:vault:001']),
  });
}

export function ascFixtureReconciliation(complete: boolean): AscReconciliationEvidence {
  return Object.freeze({
    reconciliationEvidenceCommitment: digest(complete ? 'recon-complete' : 'recon-pending'),
    reconciledAt: complete ? ASC_FIXTURE_NOW : null,
    reconciliationSourceRef: complete ? 'recon:sim:001' : null,
  });
}

export type AscFixtureVariant = 'provisional' | 'final' | 'reconciled';

export function buildAscFixtureCertificate(variant: AscFixtureVariant): AtlasSettlementCertificate {
  const economicIntentCommitment = digest('economic-intent');
  const authorizationEvidenceCommitment = digest('authorization-evidence');
  const authorizedPrincipalCommitment = digest('authorized-principal');
  const policyCommitment = digest('policy');
  const reservationCommitment = digest('reservation');
  const evidence = ascFixtureEvidence(variant !== 'provisional');
  const executionEvidenceRoot = commitCanonical({
    domain: 'sunrey.atlas.asc.fixture.execution-root.v1',
    refs: evidence.settlementLegEvidenceRefs,
  });
  const reconciliation = ascFixtureReconciliation(variant === 'reconciled');
  const finalityClassification =
    variant === 'reconciled'
      ? ('RECONCILED_FINAL' as const)
      : variant === 'final'
        ? ('INSTITUTIONALLY_FINAL' as const)
        : ('PROVISIONAL' as const);
  const certificateStatus =
    variant === 'reconciled'
      ? ('RECONCILED' as const)
      : variant === 'final'
        ? ('FINALITY_VERIFIED' as const)
        : ('PROVISIONAL' as const);
  const domainBindings = bindDomainCommitments({
    economicIntentCommitment,
    authorizationEvidenceCommitment,
    authorizedPrincipalCommitment,
    policyCommitment,
    reservationCommitment,
    executionEvidenceRoot,
    finalityClassification,
    reconciliationEvidenceCommitment: reconciliation.reconciliationEvidenceCommitment,
  });
  return signAscCertificate(
    {
      protocolVersion: ASC_PROTOCOL_VERSION,
      settlementInstructionId: ASC_FIXTURE_INSTRUCTION_ID,
      economicIntentCommitment,
      authorizedPrincipalCommitment,
      authorizationEvidenceCommitment,
      policyCommitment,
      sourceAmount: Object.freeze({
        currencyCode: 'USD',
        amountMinor: '100000',
        assetId: 'asset:usd:operating',
      }),
      destinationAmount: Object.freeze({
        currencyCode: 'USD',
        amountMinor: '100000',
        assetId: 'asset:usd:beneficiary',
      }),
      domainBindings,
      evidence,
      finalityClassification,
      reconciliation,
      chainAnchorRef: null,
      createdAt: ASC_FIXTURE_NOW,
      issuerCredentialId: ASC_FIXTURE_CREDENTIAL_ID,
      commitmentAlgorithmId: 'HMAC_SHA256_SIM_V1',
      certificateStatus,
      supersededByCertificateId: null,
      disputeRef: null,
      invalidatedAt: null,
    },
    ascFixtureSigningSecret(),
  );
}