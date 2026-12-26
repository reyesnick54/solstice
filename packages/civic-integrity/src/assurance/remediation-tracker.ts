import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { reportBodyDigest } from './canonical-report.ts';

export const SKYREY_REMEDIATION_TRACKER_REL = 'docs/assurance/skyrey-remediation-tracker.json';
export const REMEDIATION_TRACKER_SCHEMA = 'sunrey.skyrey.remediation_tracker.v1' as const;

export type RemediationFindingStatus = 'OPEN' | 'MITIGATED' | 'ACCEPTED_RISK' | 'CLOSED';

export type SkyreyRemediationFinding = Readonly<{
  readonly findingId: string;
  readonly title: string;
  readonly severity: string;
  readonly status: RemediationFindingStatus;
  readonly wave: number | null;
  readonly invariant: string | null;
  readonly evidenceRef: string;
  readonly remediation: string;
  readonly acceptedRiskRationale?: string;
  readonly legalReviewState: string;
}>;

export type SkyreyRemediationTracker = Readonly<{
  readonly schema: typeof REMEDIATION_TRACKER_SCHEMA;
  readonly updatedAtUtc: string;
  readonly findings: readonly SkyreyRemediationFinding[];
  readonly acceptedRisks: readonly Readonly<{
    readonly riskId: string;
    readonly summary: string;
    readonly owner: string;
    readonly legalReviewState: string;
  }>[];
}>;

export function loadRemediationTracker(repoRoot: string): SkyreyRemediationTracker {
  const raw = JSON.parse(readFileSync(join(repoRoot, SKYREY_REMEDIATION_TRACKER_REL), 'utf8')) as SkyreyRemediationTracker;
  if (raw.schema !== REMEDIATION_TRACKER_SCHEMA) {
    throw new Error(`remediation tracker schema mismatch: ${raw.schema}`);
  }
  return Object.freeze(raw);
}

export function remediationTrackerDigest(tracker: SkyreyRemediationTracker): string {
  return reportBodyDigest({ schema: tracker.schema, updatedAtUtc: tracker.updatedAtUtc, findings: tracker.findings, acceptedRisks: tracker.acceptedRisks });
}

export function listOpenFindings(tracker: SkyreyRemediationTracker): readonly SkyreyRemediationFinding[] {
  return Object.freeze(tracker.findings.filter((row) => row.status === 'OPEN'));
}