#!/usr/bin/env node
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { buildExternalAuditPackage, writeExternalAuditPackage } = await import(
  '../packages/civic-integrity/src/assurance/audit-package.ts'
);

const pack = buildExternalAuditPackage(ROOT);
const rel = writeExternalAuditPackage(ROOT, pack);
console.log(JSON.stringify({ path: rel, evidenceDigest: pack.digest }));