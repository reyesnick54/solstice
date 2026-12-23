/**
 * Wave 7 epoch pseudonyms for privacy mode (no stable pseudonym on operator durable stores).
 */

import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { recordPseudonym, verifierPseudonymFromSecret } from '../verification/identity.ts';
import { deriveBallotSecret } from './nullifiers.ts';

/** Epoch pseudonym for assignment when using the privacy path (derived from ballot secret). */
export function privacyEpochPseudonym(masterSecret: Uint8Array, epochId: string): string {
  const ballotSecret = deriveBallotSecret(masterSecret, epochId);
  return civicDomainDigest('sunrey/civic/privacy_epoch_pseudonym/v1', encodeString(ballotSecret));
}

/** Track-record key for privacy registrations (H of stable pseudonym, not persisted with ballots). */
export function privacyRecordPseudonym(masterSecret: Uint8Array): string {
  return recordPseudonym(verifierPseudonymFromSecret(masterSecret));
}