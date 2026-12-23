import { loadBbsPseudonymModules } from './pseudonym.ts';
import { getBbsCivicCiphersuite } from './scalars.ts';

export type BbsBlindIssueResult = Readonly<{
  readonly signature: Uint8Array;
  readonly nymSecret: bigint;
  readonly secretProverBlind: bigint;
  readonly commitmentWithProof: Uint8Array;
}>;

export async function bbsBlindIssueVerifierCredential(input: {
  readonly issuerSecretKey: Uint8Array;
  readonly issuerPublicKey: Uint8Array;
  readonly proverNym: bigint;
  readonly signerNymEntropy: bigint;
  readonly header?: Uint8Array;
  readonly messages: readonly Uint8Array[];
  readonly committedMessages?: readonly Uint8Array[];
  readonly mocked_random_scalars_options?: Record<string, unknown>;
}): Promise<BbsBlindIssueResult> {
  const { NymCommit, BlindSignWithNym, BlindVerifyWithNym } = await loadBbsPseudonymModules();
  const ciphersuite = await getBbsCivicCiphersuite();
  const { bbsSecretKeyScalar } = await import('./scalars.ts');
  const SK = await bbsSecretKeyScalar(input.issuerSecretKey);
  const committed_messages = input.committedMessages ? [...input.committedMessages] : [];
  const { commitment_with_proof, secret_prover_blind } = await NymCommit({
    prover_nym: input.proverNym,
    committed_messages,
    ciphersuite,
    ...(input.mocked_random_scalars_options !== undefined
      ? { mocked_random_scalars_options: input.mocked_random_scalars_options }
      : {}),
  });
  const signature = await BlindSignWithNym({
    SK,
    PK: input.issuerPublicKey,
    commitment_with_proof,
    header: input.header ?? new Uint8Array(),
    messages: [...input.messages],
    signer_nym_entropy: input.signerNymEntropy,
    ciphersuite,
  });
  const { verified, nym_secret: nymSecret } = await BlindVerifyWithNym({
    PK: input.issuerPublicKey,
    signature,
    header: input.header ?? new Uint8Array(),
    messages: [...input.messages],
    committed_messages,
    prover_nym: input.proverNym,
    signer_nym_entropy: input.signerNymEntropy,
    secret_prover_blind,
    ciphersuite,
  });
  if (!verified) {
    throw new Error('blind BBS credential verification failed after issuance');
  }
  return Object.freeze({
    signature,
    nymSecret,
    secretProverBlind: secret_prover_blind,
    commitmentWithProof: commitment_with_proof,
  });
}