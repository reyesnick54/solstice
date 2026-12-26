import assert from 'node:assert/strict';

import { civicDomainDigest } from '../../codec/hash.ts';
import { DetRng } from '../../verification/fixed.ts';

export type CivicFuzzProfile = {
  readonly name: 'FUZZ_SMOKE' | 'FUZZ_EXTENDED';
  readonly mutationCases: number;
};

export const CIVIC_FUZZ_SMOKE: CivicFuzzProfile = Object.freeze({
  name: 'FUZZ_SMOKE',
  mutationCases: 48,
});

export const CIVIC_FUZZ_EXTENDED: CivicFuzzProfile = Object.freeze({
  name: 'FUZZ_EXTENDED',
  mutationCases: 512,
});

function detRng(seed: bigint): DetRng {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(seed & ((1n << 64n) - 1n));
  return new DetRng('skyrey-civic-fuzz/1', bytes);
}

/** Domain-tagged digests must never throw on bounded random payloads. */
export function civicCodecFuzzNeverPanics(profile: CivicFuzzProfile, seed: bigint): void {
  const rng = detRng(seed);
  for (let i = 0; i < profile.mutationCases; i += 1) {
    const len = Number(rng.below(128n)) + 1;
    const payload = Buffer.alloc(len);
    for (let j = 0; j < len; j += 1) {
      payload[j] = Number(rng.below(256n));
    }
    const digest = civicDomainDigest('sunrey/civic/claim/v1', payload);
    assert.equal(typeof digest, 'string');
    assert.equal(digest.length, 64);
  }
}

export function runCivicFuzzProfile(profile: CivicFuzzProfile, seed: bigint): { mutationCases: number } {
  civicCodecFuzzNeverPanics(profile, seed);
  return { mutationCases: profile.mutationCases };
}