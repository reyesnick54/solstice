/// <reference path="./digitalbazaar-bbs-signatures.d.ts" />
import { bbsSignaturesModuleUrl } from './package-root.ts';
import { getBbsCivicCiphersuite } from './scalars.ts';

export type BbsPseudonymProofBundle = Readonly<{
  readonly proof: Uint8Array;
  readonly pseudonym: Uint8Array;
}>;

export type BbsPseudonymModules = Awaited<ReturnType<typeof loadBbsPseudonymModules>>;

let cached: BbsPseudonymModules | undefined;

export async function loadBbsPseudonymModules(): Promise<{
  readonly BlindSignWithNym: typeof import('@digitalbazaar/bbs-signatures/lib/bbs/pseudonym/interface.js').BlindSignWithNym;
  readonly BlindVerifyWithNym: typeof import('@digitalbazaar/bbs-signatures/lib/bbs/pseudonym/interface.js').BlindVerifyWithNym;
  readonly NymCommit: typeof import('@digitalbazaar/bbs-signatures/lib/bbs/pseudonym/interface.js').NymCommit;
  readonly ProofGenWithPseudonym: typeof import('@digitalbazaar/bbs-signatures/lib/bbs/pseudonym/interface.js').ProofGenWithPseudonym;
  readonly ProofVerifyWithPseudonym: typeof import('@digitalbazaar/bbs-signatures/lib/bbs/pseudonym/interface.js').ProofVerifyWithPseudonym;
}> {
  if (cached !== undefined) {
    return cached;
  }
  const mod = await import(bbsSignaturesModuleUrl('bbs/pseudonym/interface.js'));
  cached = mod;
  return mod;
}

export async function bbsProofGenWithPseudonym(input: {
  readonly PK: Uint8Array;
  readonly signature: Uint8Array;
  readonly header?: Uint8Array;
  readonly ph?: Uint8Array;
  readonly nym_secret: bigint;
  readonly context_id: Uint8Array;
  readonly messages?: readonly Uint8Array[];
  readonly disclosed_indexes?: readonly number[];
  readonly committed_messages?: readonly Uint8Array[];
  readonly disclosed_committed_indexes?: readonly number[];
  readonly secret_prover_blind: bigint;
  readonly mocked_random_scalars_options?: Record<string, unknown>;
}): Promise<BbsPseudonymProofBundle> {
  const { ProofGenWithPseudonym } = await loadBbsPseudonymModules();
  const ciphersuite = await getBbsCivicCiphersuite();
  const result = await ProofGenWithPseudonym({
    PK: input.PK,
    signature: input.signature,
    header: input.header ?? new Uint8Array(),
    ph: input.ph ?? new Uint8Array(),
    nym_secret: input.nym_secret,
    context_id: input.context_id,
    messages: input.messages ? [...input.messages] : [],
    disclosed_indexes: input.disclosed_indexes ? [...input.disclosed_indexes] : [],
    committed_messages: input.committed_messages ? [...input.committed_messages] : [],
    disclosed_committed_indexes: input.disclosed_committed_indexes ? [...input.disclosed_committed_indexes] : [],
    secret_prover_blind: input.secret_prover_blind,
    ciphersuite,
    ...(input.mocked_random_scalars_options !== undefined
      ? { mocked_random_scalars_options: input.mocked_random_scalars_options }
      : {}),
  });
  return Object.freeze({ proof: result.proof, pseudonym: result.pseudonym });
}

export async function bbsProofVerifyWithPseudonym(input: {
  readonly PK: Uint8Array;
  readonly proof: Uint8Array;
  readonly pseudonym: Uint8Array;
  readonly context_id: Uint8Array;
  readonly L: number;
  readonly header?: Uint8Array;
  readonly ph?: Uint8Array;
  readonly disclosed_messages: readonly Uint8Array[];
  readonly disclosed_committed_messages: readonly Uint8Array[];
  readonly disclosed_indexes: readonly number[];
  readonly disclosed_committed_indexes: readonly number[];
}): Promise<boolean> {
  const { ProofVerifyWithPseudonym } = await loadBbsPseudonymModules();
  const ciphersuite = await getBbsCivicCiphersuite();
  return ProofVerifyWithPseudonym({
    PK: input.PK,
    proof: input.proof,
    pseudonym: input.pseudonym,
    context_id: input.context_id,
    L: input.L,
    header: input.header ?? new Uint8Array(),
    ph: input.ph ?? new Uint8Array(),
    disclosed_messages: [...input.disclosed_messages],
    disclosed_committed_messages: [...input.disclosed_committed_messages],
    disclosed_indexes: [...input.disclosed_indexes],
    disclosed_committed_indexes: [...input.disclosed_committed_indexes],
    ciphersuite,
  });
}