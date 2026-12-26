#!/usr/bin/env node
/**
 * P11.9 — checks docs/assurance/skyrey-findings.json: FIXED needs an existing regression test,
 * ACCEPTED_RISK needs an approval record and an expiry (two approvers for CRITICAL / HIGH), OPEN needs
 * a due date. OPEN findings do not fail CI; OPEN CRITICAL / HIGH ones are listed because they block
 * EVIDENCE_ASSEMBLED in the P11.7 activation state machine.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { checkSkyreyFindings, loadSkyreyFindings, openCriticalHighFindings } = await import(
  '../packages/civic-integrity/src/assurance/findings.ts'
);

const tracker = loadSkyreyFindings(ROOT);
const problems = checkSkyreyFindings(ROOT, tracker);
if (problems.length > 0) {
  for (const p of problems) console.error(`  - ${p}`);
  console.error(`[check:skyrey-findings] ${problems.length} problem(s)`);
  process.exit(1);
}
const blocking = openCriticalHighFindings(tracker);
const counts = {};
for (const f of tracker.findings) counts[f.status] = (counts[f.status] ?? 0) + 1;
console.log(`[check:skyrey-findings] ${tracker.findings.length} findings ok ${JSON.stringify(counts)}`);
if (blocking.length > 0) {
  console.log(`[check:skyrey-findings] OPEN CRITICAL/HIGH (block EVIDENCE_ASSEMBLED): ${blocking.map((f) => f.findingId).join(', ')}`);
}
