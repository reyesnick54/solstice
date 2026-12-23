declare module '@digitalbazaar/bbs-signatures' {
  export const CIPHERSUITES: Readonly<{
    readonly BLS12381_SHAKE256: string;
    readonly BLS12381_SHA256: string;
  }>;

  export function generateKeyPair(input?: {
    readonly seed?: Uint8Array;
    readonly ciphersuite?: string;
  }): Promise<{ readonly secretKey: Uint8Array; readonly publicKey: Uint8Array }>;

  export function sign(input: {
    readonly secretKey: Uint8Array;
    readonly publicKey: Uint8Array;
    readonly header: Uint8Array;
    readonly messages: readonly Uint8Array[];
    readonly ciphersuite?: string;
  }): Promise<Uint8Array>;

  export function verifySignature(input: {
    readonly publicKey: Uint8Array;
    readonly header: Uint8Array;
    readonly messages: readonly Uint8Array[];
    readonly signature: Uint8Array;
    readonly ciphersuite?: string;
  }): Promise<boolean>;
}