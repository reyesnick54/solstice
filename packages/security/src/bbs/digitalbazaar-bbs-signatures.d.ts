/** Ambient types for ADR-0054 pin `@digitalbazaar/bbs-signatures@3.1.0` (no upstream @types package). */
declare module '@digitalbazaar/bbs-signatures' {
  export function generateKeyPair(options?: { ciphersuite?: string; seed?: Uint8Array }): Promise<{
    publicKey: Uint8Array;
    secretKey: Uint8Array;
  }>;
  export function bls12381ToBbs(options: {
    publicKey: Uint8Array;
    secretKey: Uint8Array;
  }): Promise<{ publicKey: Uint8Array; secretKey: Uint8Array }>;
  export const BLS12_381_SHA256: string;
}