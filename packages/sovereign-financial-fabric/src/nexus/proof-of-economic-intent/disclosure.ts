import { objectCommitmentId } from '@solstice/sff-shared-foundations';

import type { PeiDisclosureProfile } from './constants.ts';
import type { PeiDisclosedProof, ProofOfEconomicIntent } from './types.ts';

const PROFILE_FIELDS: Readonly<Record<PeiDisclosureProfile, readonly string[]>> = Object.freeze({
  ORIGINAL_PARTICIPANTS: Object.freeze([
    'proofId',
    'economicMessageRef',
    'intentCommitmentId',
    'economicTermsCommitment',
    'verificationClassification',
  ]),
  AUTHORIZED_FINANCIAL_INSTITUTION: Object.freeze([
    'proofId',
    'domainId',
    'intentCommitmentId',
    'policyCommitment',
    'permittedAudience',
    'economicTermsCommitment',
  ]),
  MERCHANT_COUNTERPARTY: Object.freeze(['proofId', 'intendedCounterpartyRef', 'economicTermsCommitment', 'createdAt']),
  APPROVED_AUDITOR: Object.freeze(['proofId', 'intentCommitmentId', 'evidenceRefs', 'verificationClassification']),
  REGULATOR: Object.freeze(['proofId', 'mandateRef', 'policyCommitment', 'economicActionClassification']),
  EXTERNAL_VERIFIER: Object.freeze(['proofId', 'intentCommitmentId', 'signatureAlgorithm', 'digitalSignatureHex']),
});

export function discloseProof(
  proof: ProofOfEconomicIntent,
  profile: PeiDisclosureProfile,
  disclosedAt: string,
): PeiDisclosedProof {
  const fields = PROFILE_FIELDS[profile] ?? [];
  const disclosed: Record<string, string | null> = {};
  for (const key of fields) {
    const raw = (proof as Record<string, unknown>)[key];
    if (raw === null || raw === undefined) {
      disclosed[key] = null;
    } else if (typeof raw === 'string') {
      disclosed[key] = raw;
    } else if (typeof raw === 'object') {
      disclosed[key] = JSON.stringify(raw);
    } else {
      disclosed[key] = String(raw);
    }
  }
  const disclosureDigest = objectCommitmentId('SFF_PROOF_OF_ECONOMIC_INTENT_V1', {
    kind: 'DISCLOSURE',
    profile,
    proofId: proof.proofId,
    disclosed,
  });
  return Object.freeze({
    profile,
    proofId: proof.proofId,
    disclosedFields: Object.freeze(disclosed),
    disclosedAt,
    disclosureDigest,
  });
}