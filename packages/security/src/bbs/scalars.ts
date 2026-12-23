import { createHash } from 'node:crypto';

import { mod } from '@noble/curves/abstract/modular.js';
import { bytesToNumberBE } from '@noble/curves/utils.js';

import { bbsSignaturesModuleUrl } from './package-root.ts';
import { BBS_CIVIC_CIPHERSUITE } from './constants.ts';

type BbsCiphersuite = {
  readonly octet_scalar_length: number;
  readonly r: bigint;
};

let cachedCiphersuite: BbsCiphersuite | undefined;

export async function getBbsCivicCiphersuite(): Promise<BbsCiphersuite> {
  if (cachedCiphersuite !== undefined) {
    return cachedCiphersuite;
  }
  const { getCiphersuite } = await import(bbsSignaturesModuleUrl('bbs/ciphersuites.js'));
  cachedCiphersuite = getCiphersuite(BBS_CIVIC_CIPHERSUITE) as BbsCiphersuite;
  return cachedCiphersuite;
}

export async function bbsSecretKeyScalar(secretKey: Uint8Array): Promise<bigint> {
  const ciphersuite = await getBbsCivicCiphersuite();
  const sk = mod(bytesToNumberBE(secretKey), ciphersuite.r);
  if (sk === 0n) {
    throw new TypeError('invalid BBS secret key scalar');
  }
  return sk;
}

/** Map a 32-byte holder secret to a BBS prover nym scalar (client-side only). */
export async function bbsProverNymScalarFromSecret(secret: Uint8Array): Promise<bigint> {
  if (secret.length !== 32) {
    throw new TypeError('holder secret must be exactly 32 bytes');
  }
  const ciphersuite = await getBbsCivicCiphersuite();
  const digest = createHash('sha256').update('sunrey/civic/bbs_holder_nym/v1\0').update(secret).digest();
  const scalar = mod(bytesToNumberBE(digest), ciphersuite.r);
  if (scalar === 0n) {
    throw new TypeError('invalid prover nym scalar');
  }
  return scalar;
}

/** Deterministic fixture entropy for tests (never production issuance). */
export async function bbsGenerateFixtureKeyPair(seed: Uint8Array): Promise<{
  readonly secretKey: Uint8Array;
  readonly publicKey: Uint8Array;
}> {
  const { generateKeyPair } = await import(bbsSignaturesModuleUrl('index.js'));
  return generateKeyPair({
    ciphersuite: BBS_CIVIC_CIPHERSUITE,
    seed,
  });
}

export async function bbsFixtureEntropyScalar(label: string): Promise<bigint> {
  const ciphersuite = await getBbsCivicCiphersuite();
  const digest = createHash('sha256').update(`sunrey/civic/bbs_fixture_entropy/v1\0${label}`, 'utf8').digest();
  const scalar = mod(bytesToNumberBE(digest), ciphersuite.r);
  if (scalar === 0n) {
    throw new TypeError('invalid fixture entropy scalar');
  }
  return scalar;
}