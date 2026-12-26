#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertClaimStatusModelMatchesImplementation } from './conformance.ts';
import { assertTestimonyPostureFlagsMatchImplementation } from './vault-flags-conformance.ts';
import { CIVIC_FUZZ_EXTENDED, CIVIC_FUZZ_SMOKE, runCivicFuzzProfile } from './fuzz/civic-fuzz.ts';
import { runAllSkyreyFormalModelChecks } from './models/index.ts';
import { resolveSkyreyFormalProfile } from './profiles.ts';
import { runClaimStatusRandomWalk, runCivicDigestStabilityProperty } from './property-sequences.ts';
import { buildSkyreyFormalAssuranceReport } from './report.ts';
import { loadSkyreyFormalModelRegistry, loadSkyreyInvariantRegistry } from './registry.ts';

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

function usage(): string {
  return [
    'skyrey-formal smoke',
    'skyrey-formal extended',
    'skyrey-formal report',
    'skyrey-formal registry',
    'skyrey-formal fuzz-smoke',
    'skyrey-formal fuzz-extended',
  ].join('\n');
}

function runFormal(profileName: 'FORMAL_SMOKE' | 'FORMAL_EXTENDED'): void {
  const profile = resolveSkyreyFormalProfile(profileName);
  assertClaimStatusModelMatchesImplementation();
  assertTestimonyPostureFlagsMatchImplementation();
  const results = runAllSkyreyFormalModelChecks();
  runClaimStatusRandomWalk(profile.propertySequenceCases, 0x1133n);
  runCivicDigestStabilityProperty(profile.propertySequenceCases, 0x1134n);
  const report = buildSkyreyFormalAssuranceReport('1970-01-01T00:00:00Z');
  if (report.qualificationBlocked) {
    throw new Error('SkyRey formal qualification blocked');
  }
  const outDir = join(PKG_ROOT, 'formal/reports');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `skyrey-formal-${profile.name.toLowerCase()}.json`), `${JSON.stringify({ profile: profile.name, results, report }, null, 2)}\n`);
  console.log(JSON.stringify({ profile: profile.name, models: results.length, statesExplored: results.map((r) => r.statesExplored) }, null, 2));
}

function main(argv: readonly string[]): void {
  const command = argv[0];
  if (command === 'smoke') {
    runFormal('FORMAL_SMOKE');
    return;
  }
  if (command === 'extended') {
    runFormal('FORMAL_EXTENDED');
    return;
  }
  if (command === 'report') {
    console.log(JSON.stringify(buildSkyreyFormalAssuranceReport('1970-01-01T00:00:00Z'), null, 2));
    return;
  }
  if (command === 'registry') {
    console.log(
      JSON.stringify(
        { invariants: loadSkyreyInvariantRegistry(), models: loadSkyreyFormalModelRegistry() },
        null,
        2,
      ),
    );
    return;
  }
  if (command === 'fuzz-smoke') {
    const seed = 0x1135n;
    console.log(JSON.stringify(runCivicFuzzProfile(CIVIC_FUZZ_SMOKE, seed), null, 2));
    return;
  }
  if (command === 'fuzz-extended') {
    console.log(JSON.stringify(runCivicFuzzProfile(CIVIC_FUZZ_EXTENDED, 0x1136n), null, 2));
    return;
  }
  throw new Error(usage());
}

try {
  main(process.argv.slice(2));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
}