#!/usr/bin/env node
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { buildGoNoGoReport, writeGoNoGoReport } = await import('../packages/civic-integrity/src/assurance/go-no-go.ts');

const qualificationPassed = process.env.SKYREY_GONOGO_QUAL_PASS !== '0';
const fuzzSmokePassed = process.env.SKYREY_GONOGO_FUZZ_PASS !== '0';
const formalSmokePassed = process.env.SKYREY_GONOGO_FORMAL_PASS !== '0';
const generatedAtUtc = '2026-12-26T00:00:00.000Z';

const report = buildGoNoGoReport({
  repoRoot: ROOT,
  qualificationPassed,
  fuzzSmokePassed,
  formalSmokePassed,
  generatedAtUtc,
});
writeGoNoGoReport(ROOT, report);
console.log(JSON.stringify({ engineeringGo: report.engineeringGo, evidenceDigest: report.digest, blockers: report.blockers }));
if (!report.engineeringGo && process.env.SKYREY_GONOGO_ALLOW_NO_GO !== '1') {
  process.exit(1);
}