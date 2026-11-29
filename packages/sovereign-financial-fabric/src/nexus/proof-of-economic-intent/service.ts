import { tryConsumeInstruction } from './consumption.ts';
import { discloseProof } from './disclosure.ts';
import { signProofOfEconomicIntent } from './signing.ts';
import { InMemoryPeiStore } from './store.ts';
import { translateProofToActionIntent } from './translation.ts';
import { verifyProofOfEconomicIntent } from './verification.ts';
import type { PeiDisclosureProfile } from './constants.ts';
import type { PeiBuildInput, PeiSigningCredential, PeiVerificationContext } from './types.ts';
import type { CanonicalEconomicTerms, ProofOfEconomicIntent } from './types.ts';

export type PeiEvidenceSealer = {
  seal(kind: string, payload: unknown): { readonly evidenceId: string };
};

export type PeiService = {
  readonly createProof: (input: PeiBuildInput, credential: PeiSigningCredential) => ProofOfEconomicIntent;
  readonly verify: (
    proof: ProofOfEconomicIntent,
    economicTerms: CanonicalEconomicTerms,
    credential: PeiSigningCredential,
    context: PeiVerificationContext,
  ) => ReturnType<typeof verifyProofOfEconomicIntent>;
  readonly translateToActionIntent: typeof translateProofToActionIntent;
  readonly consumeForExecution: (input: {
    readonly proofId: string;
    readonly amountMinor: string;
    readonly nowUtc: string;
    readonly executionRef: string | null;
  }) => ReturnType<typeof tryConsumeInstruction>;
  readonly revoke: (proofId: string) => void;
  readonly disclose: (proofId: string, profile: PeiDisclosureProfile, disclosedAt: string) => ReturnType<typeof discloseProof>;
  readonly snapshot: () => ReturnType<InMemoryPeiStore['snapshot']>;
  readonly rehydrate: (snapshot: ReturnType<InMemoryPeiStore['snapshot']>) => void;
};

export function createPeiService(evidence?: PeiEvidenceSealer): PeiService {
  const store = new InMemoryPeiStore();

  return Object.freeze({
    createProof(input, credential) {
      const proof = signProofOfEconomicIntent(input, credential);
      store.persistProof(proof);
      if (evidence !== undefined) {
        evidence.seal('NEXUS_PROOF_OF_ECONOMIC_INTENT', {
          proofId: proof.proofId,
          intentCommitmentId: proof.intentCommitmentId,
        });
      }
      return proof;
    },
    verify(proof, economicTerms, credential, context) {
      return verifyProofOfEconomicIntent({ proof, economicTerms, credential, context });
    },
    translateToActionIntent: translateProofToActionIntent,
    consumeForExecution(input) {
      const proof = store.getProof(input.proofId);
      if (proof === null) {
        return Object.freeze({ ok: false, reason: 'UNKNOWN_PROOF' });
      }
      const ledger = store.getConsumption(input.proofId);
      if (ledger === null) {
        return Object.freeze({ ok: false, reason: 'UNKNOWN_LEDGER' });
      }
      const result = tryConsumeInstruction({
        proof,
        ledger,
        amountMinor: input.amountMinor,
        nowUtc: input.nowUtc,
        executionRef: input.executionRef,
      });
      if (result.ok) {
        store.appendConsumption(result.record);
        store.updateConsumptionLedger(result.ledger);
        if (evidence !== undefined) {
          evidence.seal('NEXUS_PEI_INSTRUCTION_CONSUMPTION', result.record);
        }
      }
      return result;
    },
    revoke(proofId) {
      store.revokeProof(proofId);
    },
    disclose(proofId, profile, disclosedAt) {
      const proof = store.getProof(proofId);
      if (proof === null) {
        throw new Error('unknown proof');
      }
      return discloseProof(proof, profile, disclosedAt);
    },
    snapshot() {
      return store.snapshot();
    },
    rehydrate(snapshot) {
      store.rehydrate(snapshot);
    },
  });
}