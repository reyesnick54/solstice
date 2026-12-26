#!/usr/bin/env node
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defaultCounselPackRepoRoot } from '../packages/civic-integrity/src/assurance/counsel-pack.ts';
import { writeSkyreyAuditPackage } from '../packages/civic-integrity/src/assurance/audit-package.ts';
import { buildSkyreyCivicSbom } from './sunrey-testnet-sbom.mjs';

const repoRoot = defaultCounselPackRepoRoot();
const outArg = process.argv[2];
const outDir = outArg
  ? isAbsolute(outArg)
    ? outArg
    : join(repoRoot, outArg)
  : join(repoRoot, 'dist', 'skyrey-audit-package');

const manifest = writeSkyreyAuditPackage({
  repoRoot,
  outDir,
  buildSbom: buildSkyreyCivicSbom,
  builtAtUtc: '2026-12-01T00:00:00.000Z',
  sourceCommit: process.env.GITHUB_SHA ?? 'local',
});

process.stdout.write(`${dirname(fileURLToPath(import.meta.url))}: wrote ${outDir} (digest ${manifest.packageDigest})\n`);
