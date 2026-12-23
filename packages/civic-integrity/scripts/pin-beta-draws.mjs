import { createHash } from 'node:crypto';
import { DetRng, q } from '../src/verification/fixed.ts';
import { betaDrawStream } from '../src/measures/math/samplers.ts';

const alpha = q(20n, 1n);
const beta = q(8n, 1n);
const rng = new DetRng('cip.math.regression.beta.v1', Uint8Array.from(Buffer.from('beta-20-8-seed')));
const draws = betaDrawStream(rng, alpha, beta, 8);
const strings = draws.map((d) => d.toString(10));
const digest = createHash('sha256').update(strings.join(',')).digest('hex');
console.log(JSON.stringify({ strings, digest }, null, 2));