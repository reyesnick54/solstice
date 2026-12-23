#!/usr/bin/env node
/**
 * Recompute a Wave 6 bridging model digest from ratings JSON and a beacon seed (hex).
 * Usage: node scripts/skyrey-bridge-replay.mjs <beacon-hex> < ratings.json
 */
import { readFileSync } from 'node:fs';

const beaconHex = process.argv[2];
if (!beaconHex || !/^[0-9a-f]+$/iu.test(beaconHex)) {
  console.error('usage: skyrey-bridge-replay.mjs <beacon-hex> < ratings.json');
  process.exit(1);
}

const payload = JSON.parse(readFileSync(0, 'utf8'));
const { fitBridging } = await import('../packages/civic-integrity/src/verification/bridging.ts');

const ratings = payload.ratings.map((row) => ({
  voter: row.voter,
  claimId: row.claimId,
  r: BigInt(row.r),
}));

const model = fitBridging(ratings, Buffer.from(beaconHex, 'hex'));
console.log(
  JSON.stringify(
    {
      digest: model.digest,
      mu: model.mu.toString(),
    },
    null,
    2,
  ),
);