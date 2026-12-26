#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonicalJson } from '../packages/evidence/src/vault.ts';
import { sha256FileHex } from '../packages/civic-integrity/src/assurance/canonical.ts';
import {
  buildCounselEvidencePack,
  defaultCounselPackRepoRoot,
} from '../packages/civic-integrity/src/assurance/counsel-pack.ts';

const repoRoot = defaultCounselPackRepoRoot();
const outArg = process.argv[2];
const outDir = outArg
  ? isAbsolute(outArg)
    ? outArg
    : join(repoRoot, outArg)
  : join(repoRoot, 'dist', 'skyrey-counsel-pack');
mkdirSync(outDir, { recursive: true });

const pack = buildCounselEvidencePack({ repoRoot });
const packPath = join(outDir, 'counsel-pack.json');
writeFileSync(packPath, `${canonicalJson(pack)}\n`);
const counselPackFileSha256 = sha256FileHex(packPath);

const manifest = {
  schema: 'sunrey.skyrey.counsel_pack_manifest.v1',
  packId: pack.packId,
  packDigest: pack.packDigest,
  artifacts: [
    {
      name: 'counsel-pack.json',
      sha256: counselPackFileSha256,
    },
  ],
};
const manifestPath = join(outDir, 'manifest.json');
writeFileSync(manifestPath, `${canonicalJson(manifest)}\n`);

process.stdout.write(`${dirname(fileURLToPath(import.meta.url))}: wrote ${packPath}\n`);