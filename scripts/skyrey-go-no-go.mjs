#!/usr/bin/env node
/**
 * P11.6 — SkyRey civic trust go / no-go (nine metrics). Simulation data cannot yield GO.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const { runSkyReyGoNoGoAssurance } = await import(
  '../packages/civic-integrity/src/assurance/trust-metrics-go-no-go.ts'
);

const wallClockUtc = process.env.SKYREY_GONOGO_WALL_CLOCK ?? new Date().toISOString();

const result = await runSkyReyGoNoGoAssurance({
  repoRoot: ROOT,
  wallClockUtc,
  sealToVault: true,
});

console.log(
  JSON.stringify({
    decision: result.report.decision,
    reportDigest: result.report.reportDigest,
    latestPath: result.latestPath,
  }),
);

const allowNoGo =
  process.env.SKYREY_GONOGO_ALLOW_NO_GO === '1' || process.env.SKYREY_QUALIFY_RUN === '1';
if (result.report.decision !== 'GO' && !allowNoGo) {
  process.exit(1);
}