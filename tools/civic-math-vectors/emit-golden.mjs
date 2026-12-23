import { readFileSync } from 'node:fs';
import { qln, qexp, qpow } from '../../packages/civic-integrity/src/measures/math/kernel.ts';

const payload = JSON.parse(readFileSync(0, 'utf8'));
const out = { qln: [], qexp: [], qpow: [] };
for (const x of payload.qlnIn) {
  out.qln.push(qln(BigInt(x)).toString(10));
}
for (const y of payload.qexpIn) {
  out.qexp.push(qexp(BigInt(y)).toString(10));
}
for (const row of payload.qpowIn) {
  out.qpow.push(qpow(BigInt(row.base), BigInt(row.exp)).toString(10));
}
process.stdout.write(JSON.stringify(out));