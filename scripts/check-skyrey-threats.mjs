#!/usr/bin/env node
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { assertThreatCoverage } = await import('../packages/civic-integrity/src/assurance/threat-coverage.ts');

try {
  assertThreatCoverage(ROOT);
  console.log('[check:skyrey-threats] threat model test anchors satisfied or waived');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[check:skyrey-threats] ${message}`);
  process.exit(1);
}