#!/usr/bin/env node
import { runSunreyBench } from '../packages/sunrey-chain/src/perf/cli.ts';
import { measureExplorer } from '../packages/sunrey-explorer/src/perf.ts';
import { measureExchange } from '../packages/sunrey-exchange/src/perf.ts';
import { measureSdk } from '../packages/sunrey-sdk/src/perf.ts';
import { createHeliosIntegratedMemoryHarness } from '../packages/platform/src/helios/hardening/memory-soak-snapshot.ts';

const argv = process.argv.slice(2);

// Wave 11 / P11.4 — SkyRey civic suite: `sunrey-bench skyrey --profile PERF_SMOKE|PERF_FULL [--json path]`.
if (argv[0] === 'skyrey') {
  const { runSkyreyPerformanceSuite } = await import('../packages/civic-integrity/src/assurance/performance.ts');
  const { writeFileSync } = await import('node:fs');
  const profileIndex = argv.indexOf('--profile');
  const profile = profileIndex >= 0 ? argv[profileIndex + 1] : 'PERF_SMOKE';
  if (profile !== 'PERF_SMOKE' && profile !== 'PERF_FULL') {
    console.error('usage: sunrey-bench skyrey --profile PERF_SMOKE|PERF_FULL [--json path] [--only id,id]');
    process.exit(2);
  }
  const onlyIndex = argv.indexOf('--only');
  const only = onlyIndex >= 0 ? argv[onlyIndex + 1].split(',') : undefined;
  const report = await runSkyreyPerformanceSuite(profile, only ? { only } : {});
  const jsonIndex = argv.indexOf('--json');
  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  if (jsonIndex >= 0) writeFileSync(argv[jsonIndex + 1], serialized);
  process.stdout.write(serialized);
  const over = Object.entries(report.runMetadata.withinBudget).filter(([, ok]) => !ok).map(([id]) => id);
  if (over.length > 0) {
    console.error(`[sunrey-bench skyrey] over budget: ${over.join(', ')}`);
    process.exit(1);
  }
  process.exit(0);
}
const isSoak = argv[0] === 'soak' || (argv.includes('soak') && argv[0] !== 'compare');
const integratedOn = process.env.SUNREY_BENCH_HELIOS_INTEGRATED === '1';

const code = runSunreyBench(argv, {
  explorer: { measure: measureExplorer },
  exchange: { measure: measureExchange },
  sdk: { measure: measureSdk },
  ...(isSoak && integratedOn ? { soakIntegrated: createHeliosIntegratedMemoryHarness() } : {}),
});
process.exit(code);
