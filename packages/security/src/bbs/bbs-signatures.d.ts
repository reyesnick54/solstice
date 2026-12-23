declare module '@digitalbazaar/bbs-signatures' {
  export const CIPHERSUITES: Readonly<{
    readonly BLS12381_SHAKE256: 'BLS12-381-SHAKE-256';
    readonly BLS12381_SHA256: 'BLS12-381-SHA-256';
  }>;

  export function generateKeyPair(input?: {
    readonly seed?: Uint8Array;
    readonly ciphersuite?: string;
  }): Promise<{ readonly publicKey: Uint8Array; readonly secretKey: Uint8Array }>;

  export function secretKeyToPublicKey(input?: {
    readonly secretKey: Uint8Array;
    readonly ciphersuite?: string;
  }): Promise<Uint8Array>;

  export function sign(input: {
    readonly secretKey: Uint8Array;
    readonly publicKey?: Uint8Array;
    readonly header: Uint8Array;
    readonly messages: Uint8Array[];
    readonly ciphersuite?: string;
  }): Promise<Uint8Array>;

  export function verifySignature(input: {
    readonly publicKey: Uint8Array;
    readonly signature: Uint8Array;
    readonly header: Uint8Array;
    readonly messages: Uint8Array[];
    readonly ciphersuite?: string;
  }): Promise<boolean>;

  export function deriveProof(input: {
    readonly publicKey: Uint8Array;
    readonly signature: Uint8Array;
    readonly header: Uint8Array;
    readonly messages: Uint8Array[];
    readonly presentationHeader: Uint8Array;
    readonly disclosedMessageIndexes: number[];
    readonly ciphersuite?: string;
  }): Promise<Uint8Array>;

  export function verifyProof(input: {
    readonly publicKey: Uint8Array;
    readonly proof: Uint8Array;
    readonly header: Uint8Array;
    readonly presentationHeader: Uint8Array;
    readonly disclosedMessages: Uint8Array[];
    readonly disclosedMessageIndexes: number[];
    readonly ciphersuite?: string;
  }): Promise<boolean>;
}