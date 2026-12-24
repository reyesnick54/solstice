/**
 * Writes api/sunrey-civic-verifier-vectors-v1.json: shared vectors for the TypeScript and Rust CIP verifiers
 * (P9.8). Run: node --experimental-strip-types scripts/write-sdk-vectors.mjs [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { buildSdkVectors } = await import('../src/verifiers/vectors.ts');

const target = join(fileURLToPath(new URL('../../../', import.meta.url)), 'api', 'sunrey-civic-verifier-vectors-v1.json');
const text = `${JSON.stringify(buildSdkVectors(), null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== text) {
    process.stderr.write('api/sunrey-civic-verifier-vectors-v1.json is stale: run scripts/write-sdk-vectors.mjs\n');
    process.exit(1);
  }
  process.stdout.write('sdk vectors ok\n');
} else {
  writeFileSync(target, text);
  process.stdout.write(`wrote ${target}\n`);
}
