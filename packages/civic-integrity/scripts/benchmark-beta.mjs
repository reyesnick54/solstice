import { performance } from 'node:perf_hooks';

import { DetRng, q } from '../src/verification/fixed.ts';
import { sampleBetaQ32 } from '../src/measures/math/samplers.ts';

const alpha = q(20n, 1n);
const beta = q(8n, 1n);
const count = 100_000;
const rng = new DetRng('cip.math.benchmark.beta.v1', Uint8Array.from(Buffer.from('benchmark-beta-20-8')));

const start = performance.now();
for (let i = 0; i < count; i++) {
  sampleBetaQ32(rng, alpha, beta);
}
const elapsedMs = performance.now() - start;
const perDrawUs = (elapsedMs * 1000) / count;

console.log(
  JSON.stringify(
    {
      draws: count,
      alphaQ32: alpha.toString(10),
      betaQ32: beta.toString(10),
      elapsedMs: Number(elapsedMs.toFixed(3)),
      perDrawMicros: Number(perDrawUs.toFixed(3)),
    },
    null,
    2,
  ),
);