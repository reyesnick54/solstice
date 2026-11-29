import { SFF3_059_REFERENCE } from './constants.ts';
import { SFF3_WORKLOAD_PROFILES } from './workload-profiles.ts';
import { deriveReleaseBlockers } from './release-matrix.ts';
import type { QualificationMatrixRow, Sff3QualificationReport, InfrastructureScalingNote } from './types.ts';

export function buildSff3QualificationReport(input: {
  readonly environment: Record<string, unknown>;
  readonly suites: readonly Record<string, unknown>[];
  readonly matrix: readonly QualificationMatrixRow[];
  readonly bottlenecks: readonly string[];
  readonly scalingNotes: readonly InfrastructureScalingNote[];
  readonly securityQualificationSummary: string;
}): Sff3QualificationReport {
  const releaseBlockers = deriveReleaseBlockers(input.matrix);
  return Object.freeze({
    schemaVersion: 'sunrey.sff3-059-qualification.v1',
    reference: SFF3_059_REFERENCE,
    measured: true,
    environment: input.environment,
    workloadProfiles: SFF3_WORKLOAD_PROFILES.map((p) => p.id),
    suites: input.suites,
    matrix: input.matrix,
    releaseBlockers,
    bottlenecks: input.bottlenecks,
    scalingNotes: input.scalingNotes,
    independentAuditRequirements: Object.freeze([
      'Independent penetration test of Consumer BFF and Platform API authorization paths',
      'Third-party review of NEXUS relay operator isolation boundaries (SFF3-048)',
      'Institutional ATLAS adapter security review prior to any LIVE_* activation',
      'Supply-chain attestation review for PRISM provider-candidate adapters',
    ]),
    securityQualificationSummary: input.securityQualificationSummary,
  });
}

export function formatQualificationReportMarkdown(report: Sff3QualificationReport): string {
  const lines: string[] = [
    '# SFF3-059 Integrated Performance and Security Qualification Report',
    '',
    `**Reference:** ${report.reference}`,
    `**Commit:** ${String(report.environment.sourceCommit ?? 'unknown')}`,
    `**Recorded:** ${String(report.environment.recordedAtUtc ?? '')}`,
    `**Class:** ENGINEERING_MEASUREMENT — not contractual SLAs`,
    '',
    '## Test environment',
    '',
    '```json',
    JSON.stringify(report.environment, null, 2),
    '```',
    '',
    '## Workload profiles',
    '',
    ...SFF3_WORKLOAD_PROFILES.map((p) => `- **${p.id}**: ${p.description}`),
    '',
    '## Release qualification matrix',
    '',
    '| Requirement | Category | Disposition |',
    '| --- | --- | --- |',
    ...report.matrix.map((r) => `| ${r.requirementId} | ${r.category} | ${r.disposition} |`),
    '',
    '## Release blockers',
    '',
    ...(report.releaseBlockers.length === 0
      ? ['_None from measured matrix on this host._', '']
      : report.releaseBlockers.map((b) => `- ${b}`)),
    '',
    '## Bottlenecks',
    '',
    ...report.bottlenecks.map((b) => `- ${b}`),
    '',
    '## Scaling notes',
    '',
    ...report.scalingNotes.map((s) => `- **${s.dimension}** (${s.class}): ${s.observation}`),
    '',
    '## Security qualification',
    '',
    report.securityQualificationSummary,
    '',
    '## Independent audit requirements',
    '',
    ...report.independentAuditRequirements.map((a) => `- ${a}`),
    '',
    '## Suite summary',
    '',
    'See `performance/sff3/results/` JSON artifacts from `npm run qualify:sff3`.',
  ];
  return lines.join('\n');
}