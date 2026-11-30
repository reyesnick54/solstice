import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  buildReleaseQualificationMatrix,
  buildSff3QualificationReport,
  evaluateNexusDeliveryTargets,
  formatQualificationReportMarkdown,
} from '../../packages/sovereign-financial-fabric/src/sff3-performance-qualification/index.ts';
import { captureEnvironment } from '../lib/env-metadata.ts';
import { runBlockchainSuite } from './suites/blockchain.ts';
import { verifyFinancialInvariantsUnderLoad } from './lib/invariants.ts';
import { runAtlasSuite } from './suites/atlas.ts';
import { runFinancialOpsSuite } from './suites/financial-ops.ts';
import { runHeliosSuite } from './suites/helios.ts';
import { runLoadProfilesSuite } from './suites/load-profiles.ts';
import { runNexusSuite } from './suites/nexus.ts';
import { runPrismSuite } from './suites/prism.ts';
import { runSecurityConsolidationSuite } from './suites/security-consolidation.ts';

export type Sff3Profile = 'ci' | 'full';

export function sff3ResultsDir(timestamp?: string): string {
  const stamp = timestamp ?? new Date().toISOString().replace(/[:.]/g, '-');
  return join(import.meta.dirname, 'results', `sff3-059-${stamp}`);
}

export async function runSff3Qualification(options: { readonly profile?: Sff3Profile; readonly outDir?: string } = {}) {
  const profile = options.profile ?? 'full';
  const invariants = verifyFinancialInvariantsUnderLoad();

  const [financial, atlas, prism, nexus, helios, blockchain, security, load] = await Promise.all([
    runFinancialOpsSuite(profile),
    runAtlasSuite(profile),
    runPrismSuite(profile),
    runNexusSuite(profile),
    runHeliosSuite(profile),
    runBlockchainSuite(profile),
    runSecurityConsolidationSuite(),
    runLoadProfilesSuite(profile),
  ]);

  const suiteStatuses: Record<string, string> = {
    api: profile === 'ci' && financial.api.status === 'NOT_TESTED' ? 'PARTIALLY_VERIFIED' : financial.api.status,
    financial: financial.status,
    atlas: atlas.status,
    prism: prism.status,
    nexus: nexus.status,
    helios: helios.status,
    blockchain: blockchain.status,
    load: load.status,
    security: security.status,
  };

  const environmentLimited = [
    financial.database.status === 'ENVIRONMENT_LIMITED' ? 'database' : null,
    financial.api.status === 'ENVIRONMENT_LIMITED' ? 'api' : null,
  ].filter((v): v is string => v !== null);

  const matrix = buildReleaseQualificationMatrix({
    suiteStatuses,
    nexusTargets: evaluateNexusDeliveryTargets(nexus.nexusMeasured),
    financialInvariantsOk: invariants.ok,
    securityRows: security.securityRows,
    environmentLimitedSuites: environmentLimited,
  });

  const bottlenecks: string[] = [];
  const atlasP95 = (atlas.cases[0]?.latency as { p95Ms?: number })?.p95Ms;
  if (atlasP95 !== undefined && atlasP95 > 50) {
    bottlenecks.push(`ATLAS account_state_sync p95 ${atlasP95.toFixed(2)}ms — investigate adapter reliability guard`);
  }
  if (nexus.status === 'TARGET_NOT_MET') {
    bottlenecks.push('NEXUS engineering targets not fully met at attempted concurrent client scale — see constraints');
  }

  const scalingNotes = [
    {
      dimension: 'horizontal_api',
      class: 'ESTIMATE' as const,
      observation: 'Measured API concurrency envelopes from wave6; additional nodes require re-benchmark',
    },
    {
      dimension: 'nexus_relay',
      class: 'MEASURED' as const,
      observation: `Simulated ${nexus.nexusMeasured.concurrentClientsSimulated} clients in-process`,
    },
    {
      dimension: 'database',
      class: 'MEASURED' as const,
      observation: 'In-process ledger baseline; PostgreSQL qualification via qualify:backend-db',
    },
  ];

  const environment = captureEnvironment({
    benchmarkTool: 'sff3-059',
    benchmarkToolVersion: profile,
  });

  const report = buildSff3QualificationReport({
    environment: { ...environment, qualificationProfile: profile },
    suites: [
      { ...financial, nested: { api: financial.api.suite, database: financial.database.suite, exchange: financial.exchange.suite } },
      atlas,
      prism,
      nexus,
      helios,
      blockchain,
      security,
      load,
      { suite: 'invariants', ...invariants },
    ],
    matrix,
    bottlenecks: Object.freeze(bottlenecks),
    scalingNotes: Object.freeze(scalingNotes),
    securityQualificationSummary: security.summary,
  });

  const outDir = options.outDir ?? sff3ResultsDir();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'qualification.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(outDir, 'qualification.md'), `${formatQualificationReportMarkdown(report)}\n`);
  writeFileSync(join(outDir, 'matrix.json'), `${JSON.stringify(matrix, null, 2)}\n`);

  return { report, outDir };
}