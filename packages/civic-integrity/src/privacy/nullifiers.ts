/**
 * Wave 7 privacy nullifiers: derived from client master secret; never stored beside identity (CIP I3).
 */

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';

function encodeChain(parts: readonly string[]): Buffer {
  return Buffer.concat(parts.map((part) => encodeString(part)));
}

/** Per-epoch secret for ballot and pseudonym derivation; never sent to the operator. */
export function deriveBallotSecret(masterSecret: Uint8Array, epochId: string): string {
  if (masterSecret.length !== 32) {
    throw new TypeError('master secret must be 32 bytes');
  }
  if (epochId.length === 0) {
    throw new TypeError('epochId required');
  }
  return civicDomainDigest('sunrey/civic/ballot_secret/v1', Buffer.concat([masterSecret, encodeString(epochId)]));
}

/** One registration per master secret per epoch (sybil resistance without persisting identity). */
export function epochRegistrationNullifier(masterSecret: Uint8Array, epochId: string): string {
  if (masterSecret.length !== 32) {
    throw new TypeError('master secret must be 32 bytes');
  }
  if (epochId.length === 0) {
    throw new TypeError('epochId required');
  }
  return civicDomainDigest(
    'sunrey/civic/epoch_registration_nullifier/v1',
    Buffer.concat([masterSecret, encodeString(epochId)]),
  );
}

/**
 * Ballot nullifier without epochPseudonym in the preimage. Chain observers and the operator see only
 * this digest; linking to a person requires the 32-byte master secret (I3).
 */
export function privacyClaimNullifier(ballotSecret: string, claimId: string, epochId: string): string {
  if (ballotSecret.length === 0 || claimId.length === 0 || epochId.length === 0) {
    throw new TypeError('ballotSecret, claimId, and epochId are required');
  }
  return civicDomainDigest('sunrey/civic/nullifier/v1', encodeChain([ballotSecret, claimId, epochId]));
}