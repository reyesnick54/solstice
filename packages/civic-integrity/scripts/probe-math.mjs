import { readFileSync } from 'node:fs';
import { qln, qexp, qpow } from '../src/measures/math/kernel.ts';

const V = JSON.parse(readFileSync(new URL('../src/measures/math/vectors.json', import.meta.url), 'utf8'));

function miss(vec, fn) {
  let m = 0;
  for (const row of vec) {
    const got =
      row.base !== undefined ? fn(BigInt(row.base), BigInt(row.exp)) : fn(BigInt(row.in));
    const want = BigInt(row.out);
    const d = got >= want ? got - want : want - got;
    if (d > 2n) m++;
  }
  return m;
}

console.log('qln', miss(V.qln, (x) => qln(x)));
console.log('qexp', miss(V.qexp, (x) => qexp(x)));
console.log('qpow', miss(V.qpow, (x, e) => qpow(x, e)));