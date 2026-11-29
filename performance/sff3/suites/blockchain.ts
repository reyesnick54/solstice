import { runSanity } from '../../../packages/sunrey-chain/src/perf/runner.ts';
import { measureExplorer } from '../../../packages/sunrey-explorer/src/perf.ts';
import { measureExchange } from '../../../packages/sunrey-exchange/src/perf.ts';
import { measureSdk } from '../../../packages/sunrey-sdk/src/perf.ts';
import { runBlockchainBaseline } from '../../blockchain/run.ts';
import { captureEnvironment } from '../../lib/env-metadata.ts';
import type { SuiteResult } from '../../lib/report.ts';

const ports = {
  explorer: { measure: measureExplorer },
  exchange: { measure: measureExchange },
  sdk: { measure: measureSdk },
};

export async function runBlockchainSuite(profile: 'ci' | 'full'): Promise<SuiteResult> {
  if (profile === 'full') {
    return runBlockchainBaseline();
  }
  const started = Date.now();
  const sanity = runSanity(ports);
  return {
    suite: 'blockchain',
    status: sanity.invariants.every((row) => row.ok) ? 'BENCHMARKED' : 'TARGET_NOT_MET',
    durationMs: Date.now() - started,
    cases: [
      {
        name: 'sanity',
        status: sanity.invariants.every((row) => row.ok) ? 'BENCHMARKED' : 'TARGET_NOT_MET',
        profile: 'sanity',
      },
    ],
    environment: captureEnvironment({ benchmarkTool: 'sff3-059', benchmarkToolVersion: 'blockchain-ci' }),
    notes: ['CI profile runs sanity only; use qualify:sff3 without --profile ci for seven-validator'],
  };
}