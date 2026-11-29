import type { PeiPqcAgilityDescriptor } from './types.ts';
import { PEI_SIGNATURE_ALGORITHM } from './constants.ts';
import { peiSimulationVerifyHmac } from './crypto.ts';

export const PEI_CRYPTO_AGILITY: PeiPqcAgilityDescriptor = Object.freeze({
  currentAlgorithm: PEI_SIGNATURE_ALGORITHM,
  supportedFutureAlgorithms: Object.freeze(['ML-DSA-65', 'SLH-DSA-SHA2-128s']),
  verificationOnlyLegacy: Object.freeze([PEI_SIGNATURE_ALGORITHM]),
});

export type PeiSignatureVerifier = {
  readonly algorithm: string;
  verify(payload: string, signatureHex: string, publicMaterial: string): boolean;
};

export const peiVerifierRegistry: ReadonlyMap<string, PeiSignatureVerifier> = new Map([
  [
    PEI_SIGNATURE_ALGORITHM,
    {
      algorithm: PEI_SIGNATURE_ALGORITHM,
      verify(payload, signatureHex, publicMaterial) {
        return peiSimulationVerifyHmac(publicMaterial, payload, signatureHex);
      },
    },
  ],
]);