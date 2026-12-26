#!/usr/bin/env node
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { listOpenFindings, loadRemediationTracker } = await import(
  '../packages/civic-integrity/src/assurance/remediation-tracker.ts'
);

const tracker = loadRemediationTracker(ROOT);
const open = listOpenFindings(tracker);
if (open.length > 0) {
  console.error(`[check:skyrey-findings] ${open.length} OPEN findings remain:`);
  for (const row of open) {
    console.error(`  - ${row.findingId}: ${row.title}`);
  }
  process.exit(1);
}
console.log('[check:skyrey-findings] no OPEN findings in remediation tracker');