import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { listOpenFindings, loadRemediationTracker, remediationTrackerDigest } from './remediation-tracker.ts';
import { reportBodyDigest } from './canonical-report.ts';
import { buildCapabilityStateProof } from './capability-state-proof.ts';

export const GO_NO_GO_SCHEMA = 'sunrey.skyrey.go_no_go.v1' as const;

export type GoNoGoMetric = Readonly<{
  readonly metricId: string;
  readonly label: string;
  readonly target: string;
  readonly actual: string;
  readonly dataAvailability: 'MEASURED' | 'NO_DATA' | 'FIXTURE_ONLY';
  readonly met: boolean;
}>;

export type GoNoGoReport = Readonly<{
  readonly schema: typeof GO_NO_GO_SCHEMA;
  readonly generatedAtUtc: string;
  readonly engineeringGo: boolean;
  readonly blockers: readonly string[];
  readonly metrics: readonly GoNoGoMetric[];
  readonly digest: string;
}>;

export function buildGoNoGoReport(input: {
  readonly repoRoot: string;
  readonly qualificationPassed: boolean;
  readonly fuzzSmokePassed: boolean;
  readonly formalSmokePassed: boolean;
  readonly generatedAtUtc: string;
}): GoNoGoReport {
  const tracker = loadRemediationTracker(input.repoRoot);
  const open = listOpenFindings(tracker);
  const capabilityProof = buildCapabilityStateProof();

  const metrics: GoNoGoMetric[] = [
    Object.freeze({
      metricId: 'ENG-QUALIFICATION',
      label: 'SkyRey qualification orchestrator',
      target: 'pass (smoke profile)',
      actual: input.qualificationPassed ? 'pass' : 'fail',
      dataAvailability: 'MEASURED',
      met: input.qualificationPassed,
    }),
    Object.freeze({
      metricId: 'ASSURANCE-FUZZ-SMOKE',
      label: 'Fuzz smoke (sunrey-assurance)',
      target: 'no failure in smoke profile',
      actual: input.fuzzSmokePassed ? 'pass' : 'fail',
      dataAvailability: 'MEASURED',
      met: input.fuzzSmokePassed,
    }),
    Object.freeze({
      metricId: 'ASSURANCE-FORMAL-SMOKE',
      label: 'Formal smoke (TLA+/explicit-state)',
      target: 'model checked within stated bounds',
      actual: input.formalSmokePassed ? 'pass' : 'fail',
      dataAvailability: 'MEASURED',
      met: input.formalSmokePassed,
    }),
    Object.freeze({
      metricId: 'CAPABILITY-LOCK',
      label: 'SkyRey capabilities LICENSE_REQUIRED',
      target: 'all six capabilities locked',
      actual: capabilityProof.skyreyCapabilities.every((c) => c.status === 'LICENSE_REQUIRED') ? 'locked' : 'drift',
      dataAvailability: 'MEASURED',
      met: capabilityProof.skyreyCapabilities.every((c) => c.status === 'LICENSE_REQUIRED'),
    }),
    Object.freeze({
      metricId: 'REMEDIATION-OPEN',
      label: 'Open remediation findings',
      target: '0 open engineering blockers',
      actual: String(open.length),
      dataAvailability: 'MEASURED',
      met: open.length === 0,
    }),
    Object.freeze({
      metricId: 'PARTNER-DESIGN',
      label: 'Paying design partners',
      target: '>= 3',
      actual: '0',
      dataAvailability: 'NO_DATA',
      met: false,
    }),
    Object.freeze({
      metricId: 'EXTERNAL-CRYPTO-AUDIT',
      label: 'Independent cryptography audit',
      target: 'recorded report',
      actual: 'not on file',
      dataAvailability: 'NO_DATA',
      met: false,
    }),
    Object.freeze({
      metricId: 'PENTEST',
      label: 'Independent penetration test',
      target: 'recorded report',
      actual: 'not on file',
      dataAvailability: 'NO_DATA',
      met: false,
    }),
    Object.freeze({
      metricId: 'DPIA',
      label: 'Data protection impact assessment',
      target: 'recorded DPIA',
      actual: 'not on file',
      dataAvailability: 'NO_DATA',
      met: false,
    }),
    Object.freeze({
      metricId: 'COUNSEL-SKYREY-ASSET',
      label: 'Counsel route for SkyRey asset and Exchange',
      target: 'counsel opinion on file',
      actual: 'RESEARCH_REQUIRED',
      dataAvailability: 'NO_DATA',
      met: false,
    }),
  ];

  metrics.sort((a, b) => (a.metricId < b.metricId ? -1 : a.metricId > b.metricId ? 1 : 0));

  const blockers: string[] = [];
  if (!input.qualificationPassed) {
    blockers.push('skyrey qualification orchestrator did not pass');
  }
  for (const metric of metrics) {
    if (metric.dataAvailability === 'MEASURED' && !metric.met) {
      blockers.push(`metric ${metric.metricId} not met (${metric.actual})`);
    }
  }

  const body = {
    schema: GO_NO_GO_SCHEMA,
    generatedAtUtc: input.generatedAtUtc,
    engineeringGo: blockers.length === 0,
    blockers,
    metrics,
    remediationTrackerDigest: remediationTrackerDigest(tracker),
  };

  return Object.freeze({
    ...body,
    digest: reportBodyDigest(body),
  });
}

export function writeGoNoGoReport(repoRoot: string, report: GoNoGoReport): string {
  const rel = 'docs/assurance/skyrey-engineering-go-no-go-latest.json';
  writeFileSync(join(repoRoot, rel), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return rel;
}