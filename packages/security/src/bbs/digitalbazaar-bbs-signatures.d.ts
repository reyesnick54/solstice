/** Ambient types for ADR-0054 pin `@digitalbazaar/bbs-signatures@3.1.0` (no upstream @types package). */
declare module '@digitalbazaar/bbs-signatures' {
  export function generateKeyPair(options?: {
    readonly ciphersuite?: string;
    readonly seed?: Uint8Array;
  }): Promise<{ readonly publicKey: Uint8Array; readonly secretKey: Uint8Array }>;
  export function bls12381ToBbs(options: {
    readonly publicKey: Uint8Array;
    readonly secretKey: Uint8Array;
  }): Promise<{ readonly publicKey: Uint8Array; readonly secretKey: Uint8Array }>;
  export const BLS12_381_SHA256: string;
}

declare module '@digitalbazaar/bbs-signatures/lib/bbs/pseudonym/interface.js' {
  export function BlindSignWithNym(input: Record<string, unknown>): Promise<Uint8Array>;
  export function BlindVerifyWithNym(
    input: Record<string, unknown>,
  ): Promise<{ readonly verified: boolean; readonly nym_secret: bigint }>;
  export function NymCommit(input: Record<string, unknown>): Promise<{
    readonly commitment_with_proof: Uint8Array;
    readonly secret_prover_blind: bigint;
  }>;
  export function ProofGenWithPseudonym(input: Record<string, unknown>): Promise<{
    readonly proof: Uint8Array;
    readonly pseudonym: Uint8Array;
  }>;
  export function ProofVerifyWithPseudonym(input: Record<string, unknown>): Promise<boolean>;
}