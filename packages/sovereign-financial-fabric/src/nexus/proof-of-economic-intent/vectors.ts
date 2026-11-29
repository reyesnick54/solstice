import { intentCommitmentId, buildIntentCommitmentMaterial } from './commitment.ts';
import { canonicalEconomicTermsCommitment } from './economic-terms.ts';
import {
  PEI_FIXTURE_AUDIENCE,
  PEI_FIXTURE_COUNTERPARTY,
  PEI_FIXTURE_DOMAIN,
  PEI_FIXTURE_EXPIRES,
  PEI_FIXTURE_IDENTITY,
  PEI_FIXTURE_NONCE,
  PEI_FIXTURE_NOT_BEFORE,
  PEI_FIXTURE_PRINCIPAL,
  PEI_FIXTURE_TERMS,
} from './fixtures.ts';

export const PEI_GOLDEN_VECTOR = Object.freeze({
  domainId: PEI_FIXTURE_DOMAIN,
  economicMessageRef: 'msg:inv-2026-0315',
  economicPayloadCommitment: 'payload-commitment:golden',
  originatingIdentityRef: PEI_FIXTURE_IDENTITY,
  controllingPrincipalRef: PEI_FIXTURE_PRINCIPAL,
  mandateRef: 'mandate:acme-treasury-v2',
  mandateVersion: '2.1.0',
  policyCommitment: 'policy-commitment:golden',
  economicTerms: PEI_FIXTURE_TERMS,
  permittedAudience: PEI_FIXTURE_AUDIENCE,
  intendedCounterpartyRef: PEI_FIXTURE_COUNTERPARTY,
  replay: Object.freeze({
    nonce: PEI_FIXTURE_NONCE,
    issuedAt: '2026-03-15T10:00:00.000Z',
    expiresAt: PEI_FIXTURE_EXPIRES,
  }),
  notBefore: PEI_FIXTURE_NOT_BEFORE,
});

export const PEI_GOLDEN_TERMS_COMMITMENT = canonicalEconomicTermsCommitment(PEI_FIXTURE_TERMS);

export const PEI_GOLDEN_INTENT_COMMITMENT = intentCommitmentId(
  buildIntentCommitmentMaterial({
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
  }),
);