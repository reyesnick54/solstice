import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import { reportBodyDigest, stripRunMetadata } from './canonical-report.ts';
import type { SkyreyQualifyStepId } from './qualify-steps.ts';

export const QUALIFICATION_SCHEMA = 'sunrey.skyrey.qualification.v1' as const;
export const QUALIFICATION_REPORT_REL = 'docs/assurance/skyrey-qualification-latest.json';

export type QualificationStepResult = Readonly<{
  readonly stepId: SkyreyQualifyStepId;
  readonly status: 'PASS' | 'FAIL' | 'SKIP';
  readonly evidenceDigest: string;
  readonly detail?: string;
}>;

export type SkyreyQualificationReport = Readonly<{
  readonly schema: typeof QUALIFICATION_SCHEMA;
  readonly profile: 'smoke' | 'extended';
  readonly overallStatus: 'PASS' | 'FAIL';
  readonly gitSha: string;
  readonly steps: readonly QualificationStepResult[];
  readonly reportDigest: string;
  readonly runMetadata: Readonly<{
    readonly startedAtUtc: string;
    readonly finishedAtUtc: string;
    readonly durationsMs: Readonly<Record<string, number>>;
    readonly runner: string;
  }>;
}>;

export function buildQualificationReport(input: {
  readonly profile: 'smoke' | 'extended';
  readonly gitSha: string;
  readonly steps: readonly QualificationStepResult[];
  readonly runMetadata: SkyreyQualificationReport['runMetadata'];
}): SkyreyQualificationReport {
  const overallStatus: SkyreyQualificationReport['overallStatus'] = input.steps.every(
    (row) => row.status === 'PASS' || row.status === 'SKIP',
  )
    ? 'PASS'
    : 'FAIL';
  const steps: SkyreyQualificationReport['steps'] = Object.freeze(
    [...input.steps].sort((a, b) => (a.stepId < b.stepId ? -1 : a.stepId > b.stepId ? 1 : 0)),
  );
  const body = {
    schema: QUALIFICATION_SCHEMA,
    profile: input.profile,
    overallStatus,
    gitSha: input.gitSha,
    steps,
  };
  const reportDigest = reportBodyDigest(body);
  return Object.freeze({
    ...body,
    reportDigest,
    runMetadata: input.runMetadata,
  }) as SkyreyQualificationReport;
}

export function digestExcludingRunMetadata(report: SkyreyQualificationReport): string {
  return reportBodyDigest(stripRunMetadata(report) as unknown as Record<string, unknown>);
}

export function writeQualificationReport(repoRoot: string, report: SkyreyQualificationReport): string {
  writeFileSync(join(repoRoot, QUALIFICATION_REPORT_REL), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return QUALIFICATION_REPORT_REL;
}

export function appendQualificationToEvidenceVault(report: SkyreyQualificationReport): string {
  const clock = new FrozenClock(asUtcInstant('2026-12-26T00:00:00.000Z'));
  const vault = new EvidenceVault(clock);
  const payload = stripRunMetadata(report);
  const record = vault.seal('skyrey.qualification.v1', payload);
  return record.recordSha256;
}