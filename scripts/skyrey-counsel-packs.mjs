#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { buildCounselPacks, writeCounselPacks } = await import(
  '../packages/civic-integrity/src/assurance/counsel-packs.ts'
);

const packs = buildCounselPacks(ROOT);
const paths = writeCounselPacks(ROOT, packs);
const evidenceDigest = createHash('sha256')
  .update(packs.map((p) => p.digest).sort().join('\n'), 'utf8')
  .digest('hex');
console.log(JSON.stringify({ written: paths, evidenceDigest }));