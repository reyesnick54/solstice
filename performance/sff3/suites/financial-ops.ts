import { runDatabaseBaseline } from '../../database/baseline.ts';
import { runExchangeBaseline } from '../../exchange/baseline.ts';
import { runApiBaseline } from '../../api/baseline.ts';
import { captureEnvironment } from '../../lib/env-metadata.ts';
import type { SuiteResult } from '../../lib/report.ts';
import type { QualificationStatus } from '../../lib/targets.ts';

function worstStatus(statuses: QualificationStatus[]): QualificationStatus {
  if (statuses.includes('TARGET_NOT_MET')) return 'TARGET_NOT_MET';
  if (statuses.includes('ENVIRONMENT_LIMITED')) return 'ENVIRONMENT_LIMITED';
  if (statuses.every((s) => s === 'TARGET_MET')) return 'TARGET_MET';
  return 'BENCHMARKED';
}

export async function runFinancialOpsSuite(profile: 'ci' | 'full'): Promise<{
  readonly suite: 'financial';
  readonly api: SuiteResult;
  readonly database: SuiteResult;
  readonly exchange: SuiteResult;
  readonly status: QualificationStatus;
  readonly durationMs: number;
  readonly cases: readonly Record<string, unknown>[];
  readonly environment: ReturnType<typeof captureEnvironment>;
}> {
  const started = Date.now();
  const database = await runDatabaseBaseline();
  const exchange = await runExchangeBaseline();
  let api: SuiteResult;
  if (profile === 'ci') {
    api = {
      suite: 'api',
      status: 'NOT_TESTED',
      durationMs: 0,
      cases: [{ name: 'api_skipped_ci_profile', status: 'NOT_TESTED', note: 'Full API suite via --profile full or npm run qualify:sff3' }],
      notes: ['CI profile skips HTTP preview server startup'],
    };
  } else {
    api = await runApiBaseline();
  }

  const status = worstStatus([database.status, exchange.status, api.status]);
  const cases = [
    ...database.cases.map((c) => ({ ...c, subsystem: 'ledger_database' })),
    ...exchange.cases.map((c) => ({ ...c, subsystem: 'exchange' })),
    ...api.cases.map((c) => ({ ...c, subsystem: 'api' })),
  ];

  return {
    suite: 'financial',
    api,
    database,
    exchange,
    status,
    durationMs: Date.now() - started,
    cases,
    environment: captureEnvironment({ benchmarkTool: 'sff3-059', benchmarkToolVersion: 'financial-ops' }),
  };
}