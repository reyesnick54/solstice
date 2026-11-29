import { runConcurrent, summarizeLatencyMs, summarizeThroughput, timeMs } from '../../lib/stats.ts';
import { captureEnvironment } from '../../lib/env-metadata.ts';
import type { SuiteResult } from '../../lib/report.ts';
import { runNexusBurstProbe } from './nexus.ts';
import { createAtlasHarness } from '../../../packages/sunrey-chain/src/atlas/harness.ts';
import { SIM_BANK_WEST_ID } from '../../../packages/sunrey-chain/src/atlas/simulator/fixtures.ts';

export async function runLoadProfilesSuite(profile: 'ci' | 'full'): Promise<SuiteResult> {
  const started = Date.now();
  const concurrencyLevels = profile === 'ci' ? [5, 20] : [10, 50, 100, 200];
  const cases: Record<string, unknown>[] = [];

  const harness = createAtlasHarness();
  const ref = { institutionId: SIM_BANK_WEST_ID, accountId: 'acct-west-usd', currency: 'USD' };

  for (const level of concurrencyLevels) {
    const latencies: number[] = [];
    let errors = 0;
    const t0 = performance.now();
    await runConcurrent(level, level * 3, async (i) => {
      const ms = await timeMs(async () => {
        const result = await harness.gateway.getAvailableBalance(SIM_BANK_WEST_ID, ref, `load-${level}-${i}`);
        if (!result.ok) errors += 1;
      });
      latencies.push(ms);
    });
    const durationMs = performance.now() - t0;
    cases.push({
      name: `progressive_atlas_balance_${level}`,
      kind: 'progressive',
      concurrency: level,
      latency: summarizeLatencyMs(latencies),
      throughput: summarizeThroughput({ requests: level * 3, durationMs, errors }),
      status: errors === 0 ? 'BENCHMARKED' : 'TARGET_NOT_MET',
    });
  }

  cases.push({
    name: 'burst_nexus_probe',
    kind: 'burst',
    ...runNexusBurstProbe(),
  });

  const miniSoakMs = profile === 'ci' ? 200 : 2_000;
  const soakLatencies: number[] = [];
  const soakEnd = Date.now() + miniSoakMs;
  let soakIterations = 0;
  while (Date.now() < soakEnd) {
    soakIterations += 1;
    soakLatencies.push(
      await timeMs(async () => {
        await harness.gateway.getAccountState(SIM_BANK_WEST_ID, ref, `soak-${soakIterations}`);
      }),
    );
  }
  cases.push({
    name: 'sustained_mini_soak',
    kind: 'soak',
    soakMs: miniSoakMs,
    iterations: soakIterations,
    latency: summarizeLatencyMs(soakLatencies),
    status: 'BENCHMARKED',
    note: profile === 'ci' ? 'Short CI soak; use SUNREY_SOAK_MS for long soak via qualify:performance' : 'Mini soak on simulation adapters',
  });

  return {
    suite: 'load',
    status: cases.some((c) => c.status === 'TARGET_NOT_MET') ? 'TARGET_NOT_MET' : 'BENCHMARKED',
    durationMs: Date.now() - started,
    cases,
    environment: captureEnvironment({ benchmarkTool: 'sff3-059', benchmarkToolVersion: 'load-profiles' }),
    notes: ['Progressive load capped by sandbox VM; not production capacity claim'],
  };
}