import assert from 'node:assert/strict';

import { isAllowedTransition } from '../../status/transitions.ts';
import { CLAIM_STATUSES, type ClaimStatus } from '../../status/status.ts';
import { DetRng } from '../../verification/fixed.ts';
import { civicRecordDigest } from '../../codec/hash.ts';

function detRngFromSeed(seed: bigint): DetRng {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(seed & ((1n << 64n) - 1n));
  return new DetRng('skyrey-formal-property/1', bytes);
}

export function runClaimStatusRandomWalk(cases: number, seed: bigint): void {
  const rng = detRngFromSeed(seed);
  for (let i = 0; i < cases; i += 1) {
    let status: ClaimStatus = 'PROPOSED';
    for (let step = 0; step < 32; step += 1) {
      const choices = CLAIM_STATUSES.filter((to) => isAllowedTransition(status, to));
      if (choices.length === 0) {
        break;
      }
      const pick = choices[Number(rng.below(BigInt(choices.length)))]!;
      assert.equal(isAllowedTransition(status, pick), true);
      status = pick;
    }
  }
}

export function runCivicDigestStabilityProperty(cases: number, seed: bigint): void {
  const rng = detRngFromSeed(seed + 1n);
  const record = Object.freeze({
    subjectId: 'institution:fixture-1',
    domain: 'procurement',
    sequence: 0,
  });
  const baseline = civicRecordDigest('sunrey/civic/ceg_node/v1', record);
  for (let i = 0; i < cases; i += 1) {
    void rng.nextU64();
    assert.equal(civicRecordDigest('sunrey/civic/ceg_node/v1', record), baseline);
  }
}