#!/usr/bin/env node
/** P11.9 — builds docs/assurance/skyrey-audit-package/ (manifest, crypto inventory, civic SBOM). */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { buildExternalAuditPackage, writeExternalAuditPackage } = await import(
  '../packages/civic-integrity/src/assurance/audit-package.ts'
);
const { buildCivicCycloneDxSbom } = await import('./sunrey-testnet-sbom.mjs');

const built = buildExternalAuditPackage(ROOT, buildCivicCycloneDxSbom);
const files = writeExternalAuditPackage(ROOT, built);
console.log(
  JSON.stringify({
    files,
    digest: built.manifest.digest,
    cryptoPrimitives: built.cryptoInventory.length,
    sbomComponents: built.sbom.components.length,
    openCriticalHighCount: built.manifest.openCriticalHighCount,
  }),
);
