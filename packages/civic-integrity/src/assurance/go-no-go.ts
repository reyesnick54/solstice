/**
 * P11.6 SkyRey go / no-go assurance report (simulation-first).
 */

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import { civicRecordDigest } from '../codec/hash.ts';

import {
  collectSkyReyGoNoGoMetrics,
  decideGoFromMetrics,
  type CollectGoNoGoMetricsInput,
  type SkyReyGoNoGoMetricV1,
} from './go-no-go-metrics.ts';

export const GO_NO_GO_REPORT_KIND = 'sunrey.civic.go_no_go_report.v1' as const;

export type GoNoGoReportV1 = Readonly<{
  readonly schemaVersion: typeof GO_NO_GO_REPORT_KIND;
  readonly decision: 'GO' | 'NO_GO';
  readonly metrics: readonly SkyReyGoNoGoMetricV1[];
  readonly reportDigest: string;
  readonly vaultRecordHash: string | null;
  readonly markdown: string;
  readonly runMetadata?: Readonly<{ readonly wallClockUtc: string }>;
}>;

export type GoNoGoReportBodyV1 = Omit<GoNoGoReportV1, 'reportDigest' | 'vaultRecordHash' | 'runMetadata'>;

export function digestGoNoGoReportBody(body: GoNoGoReportBodyV1): string {
  return civicRecordDigest('sunrey/civic/go_no_go_report/v1', {
    schemaVersion: body.schemaVersion,
    decision: body.decision,
    metrics: body.metrics.map((m) =>
      Object.freeze({
        metricId: m.metricId,
        status: m.status,
        observed: m.observed,
        provenance: m.provenance,
        countsForGo: m.countsForGo,
      }),
    ),
    markdown: body.markdown,
  });
}

export function renderGoNoGoMarkdown(metrics: readonly SkyReyGoNoGoMetricV1[], decision: 'GO' | 'NO_GO'): string {
  const lines = [
    '# SkyRey civic go / no-go assurance',
    '',
    `**Decision:** ${decision}`,
    '',
    '| Metric | Target | Observed | Status | Provenance | Counts for GO |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const m of metrics) {
    lines.push(
      `| ${m.metricId} | ${m.target} | ${m.observed} | ${m.status} | ${m.provenance} | ${m.countsForGo ? 'yes' : 'no'} |`,
    );
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function buildSkyReyGoNoGoReport(input: CollectGoNoGoMetricsInput & Readonly<{ readonly wallClockUtc?: string }>): GoNoGoReportV1 {
  const metrics = collectSkyReyGoNoGoMetrics(input);
  const decision = decideGoFromMetrics(metrics);
  const markdown = renderGoNoGoMarkdown(metrics, decision);
  const bodyWithoutDigest: GoNoGoReportBodyV1 = Object.freeze({
    schemaVersion: GO_NO_GO_REPORT_KIND,
    decision,
    metrics,
    markdown,
  });
  const reportDigest = digestGoNoGoReportBody(bodyWithoutDigest);
  return Object.freeze({
    ...bodyWithoutDigest,
    reportDigest,
    vaultRecordHash: null,
    ...(input.wallClockUtc ? { runMetadata: Object.freeze({ wallClockUtc: input.wallClockUtc }) } : {}),
  });
}

export function sealSkyReyGoNoGoReport(
  report: GoNoGoReportV1,
  vault: EvidenceVault,
): GoNoGoReportV1 {
  const sealed = vault.seal(GO_NO_GO_REPORT_KIND, {
    schemaVersion: report.schemaVersion,
    decision: report.decision,
    metrics: report.metrics,
    markdown: report.markdown,
    reportDigest: report.reportDigest,
  });
  return Object.freeze({
    ...report,
    vaultRecordHash: sealed.recordSha256,
  });
}

export type WriteGoNoGoLatestInput = Readonly<{
  readonly repoRoot: string;
  readonly report: GoNoGoReportV1;
}>;

/** Writes deterministic report body; runMetadata is a sibling key when present. */
export function writeSkyReyGoNoGoLatestJson(input: WriteGoNoGoLatestInput): string {
  const outPath = join(input.repoRoot, 'docs/assurance/skyrey-go-no-go-latest.json');
  const payload = Object.freeze({
    schemaVersion: input.report.schemaVersion,
    decision: input.report.decision,
    metrics: input.report.metrics,
    reportDigest: input.report.reportDigest,
    vaultRecordHash: input.report.vaultRecordHash,
    markdown: input.report.markdown,
    ...(input.report.runMetadata ? { runMetadata: input.report.runMetadata } : {}),
  });
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return outPath;
}

export async function runSkyReyGoNoGoAssurance(input: Readonly<{
  readonly repoRoot: string;
  readonly wallClockUtc: string;
  readonly sealToVault?: boolean;
}>): Promise<GoNoGoReportV1> {
  let report = buildSkyReyGoNoGoReport({
    repoRoot: input.repoRoot,
    wallClockUtc: input.wallClockUtc,
  });
  if (input.sealToVault === true) {
    const vault = new EvidenceVault(new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z')));
    report = sealSkyReyGoNoGoReport(report, vault);
  }
  writeSkyReyGoNoGoLatestJson({ repoRoot: input.repoRoot, report });
  return report;
}