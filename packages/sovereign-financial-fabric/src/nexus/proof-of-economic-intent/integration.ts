import type { ProofOfEconomicIntent } from './types.ts';

export type PeiEscBindingSlot = {
  readonly presentationDigest: string;
  readonly intentCommitmentId: string;
  readonly bindingKind: 'USER_SIGNED' | 'AGENT_PROPOSAL' | 'INSTITUTIONAL_POLICY';
};

export function bindPeiToEscSlot(proof: ProofOfEconomicIntent): PeiEscBindingSlot {
  return Object.freeze({
    presentationDigest: proof.intentCommitmentId,
    intentCommitmentId: proof.intentCommitmentId,
    bindingKind:
      proof.verificationClassification === 'MANDATE_BOUND_INSTRUCTION'
        ? 'INSTITUTIONAL_POLICY'
        : proof.verificationClassification === 'SIGNED_COMMERCIAL_PROPOSAL'
          ? 'USER_SIGNED'
          : 'AGENT_PROPOSAL',
  });
}

export type PeiCorrelationEvidence = {
  readonly economicMessageId: string;
  readonly proofOfEconomicIntentId: string;
  readonly actionIntentId: string | null;
  readonly executionAuthorityDigest: string | null;
  readonly settlementCapsuleId: string | null;
  readonly settlementCertificateId: string | null;
};

export function correlateEconomicEvidence(input: PeiCorrelationEvidence): string {
  return JSON.stringify({
    schema: 'sunrey.sff3.economic-correlation.v1',
    ...input,
  });
}