/**
 * Wave 11 / P11.9 — SkyRey remediation tracker (`docs/assurance/skyrey-findings.json`).
 *
 * Every finding ends in one of: a fix with a regression test that exists, an accepted risk with a
 * recorded approval and an expiry date, or an open item with an owner and a due date. The checker
 * (`npm run check:skyrey-findings`) enforces those rules. An OPEN CRITICAL or HIGH finding marks the
 * external audit package as not ready (`openCriticalHighCount`); it is licensing evidence, not a runtime gate.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { reportBodyDigest } from './canonical-report.ts';

export const SKYREY_FINDINGS_REL = 'docs/assurance/skyrey-findings.json' as const;
export const SKYREY_FINDINGS_SCHEMA = 'sunrey.skyrey.findings.v1' as const;

export const SKYREY_FINDING_SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'] as const;
export type SkyreyFindingSeverity = (typeof SKYREY_FINDING_SEVERITIES)[number];

export const SKYREY_FINDING_STATUSES = ['OPEN', 'FIXED', 'ACCEPTED_RISK', 'WONT_FIX'] as const;
export type SkyreyFindingStatus = (typeof SKYREY_FINDING_STATUSES)[number];

export type SkyreyFindingApproval = Readonly<{
  readonly approverId: string;
  readonly role: string;
  readonly approvedAtUtc: string;
  readonly evidenceRef: string;
}>;

export type SkyreyFinding = Readonly<{
  readonly findingId: string;
  /** INTERNAL, or the auditor's name once one is engaged. */
  readonly source: string;
  readonly severity: SkyreyFindingSeverity;
  readonly area: string;
  readonly title: string;
  readonly description: string;
  readonly status: SkyreyFindingStatus;
  readonly ownerRole: string;
  readonly dueDate: string | null;
  readonly fixCommit: string | null;
  readonly regressionTest: Readonly<{ readonly file: string; readonly name: string }> | null;
  /** Approval record for ACCEPTED_RISK (two approvers for CRITICAL and HIGH). */
  readonly acceptedBy: Readonly<{ readonly approvals: readonly SkyreyFindingApproval[]; readonly expiresOnUtc: string }> | null;
  readonly evidence: readonly string[];
}>;

export type SkyreyFindingsTracker = Readonly<{
  readonly schema: typeof SKYREY_FINDINGS_SCHEMA;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly findings: readonly SkyreyFinding[];
}>;

export function loadSkyreyFindings(repoRoot: string): SkyreyFindingsTracker {
  const raw = JSON.parse(readFileSync(join(repoRoot, SKYREY_FINDINGS_REL), 'utf8')) as SkyreyFindingsTracker;
  if (raw.schema !== SKYREY_FINDINGS_SCHEMA) {
    throw new Error(`${SKYREY_FINDINGS_REL}: schema must be ${SKYREY_FINDINGS_SCHEMA}`);
  }
  return Object.freeze(raw);
}

export function skyreyFindingsDigest(tracker: SkyreyFindingsTracker): string {
  return reportBodyDigest(tracker as unknown as Record<string, unknown>);
}

/** Exact `it(` / `test(` / `describe(` titles in a test file (the file is not run). */
function testTitles(source: string): ReadonlySet<string> {
  const titles = new Set<string>();
  for (const match of source.matchAll(/\b(?:it|test|describe)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) {
    titles.add(match[2]!.replace(/\\(['"`\\])/g, '$1'));
  }
  return titles;
}

/** Applies the tracker rules; returns one message per broken rule. */
export function checkSkyreyFindings(repoRoot: string, tracker: SkyreyFindingsTracker): readonly string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  if (tracker.legalReviewState !== 'RESEARCH_REQUIRED') {
    problems.push('tracker: legalReviewState must be RESEARCH_REQUIRED');
  }
  for (const f of tracker.findings) {
    const id = f.findingId;
    if (seen.has(id)) problems.push(`${id}: duplicate findingId`);
    seen.add(id);
    if (!(SKYREY_FINDING_SEVERITIES as readonly string[]).includes(f.severity)) problems.push(`${id}: unknown severity ${f.severity}`);
    if (!(SKYREY_FINDING_STATUSES as readonly string[]).includes(f.status)) problems.push(`${id}: unknown status ${f.status}`);
    for (const field of ['source', 'area', 'title', 'description', 'ownerRole'] as const) {
      if (typeof f[field] !== 'string' || f[field].length === 0) problems.push(`${id}: ${field} required`);
    }
    if (f.status === 'FIXED') {
      if (!f.regressionTest) {
        problems.push(`${id}: FIXED needs a regression test`);
      } else {
        const abs = join(repoRoot, f.regressionTest.file);
        if (!existsSync(abs)) {
          problems.push(`${id}: regression test file ${f.regressionTest.file} does not exist`);
        } else if (!testTitles(readFileSync(abs, 'utf8')).has(f.regressionTest.name)) {
          problems.push(`${id}: regression test "${f.regressionTest.name}" not found in ${f.regressionTest.file}`);
        }
      }
    }
    if (f.status === 'ACCEPTED_RISK') {
      const approvals = f.acceptedBy?.approvals ?? [];
      if (!f.acceptedBy || approvals.length === 0) {
        problems.push(`${id}: ACCEPTED_RISK needs an approval record`);
      }
      if (!f.acceptedBy?.expiresOnUtc) {
        problems.push(`${id}: ACCEPTED_RISK needs an expiry date`);
      }
      const distinct = new Set(approvals.map((a) => a.approverId));
      if ((f.severity === 'CRITICAL' || f.severity === 'HIGH') && distinct.size < 2) {
        problems.push(`${id}: ${f.severity} can be ACCEPTED_RISK only with two distinct approvers`);
      }
      if (approvals.some((a) => !a.approverId || !a.role || !a.approvedAtUtc || !a.evidenceRef)) {
        problems.push(`${id}: every approval needs approverId, role, approvedAtUtc and evidenceRef`);
      }
    }
    if (f.status === 'OPEN' && !f.dueDate && f.severity !== 'INFO') {
      problems.push(`${id}: OPEN needs a due date`);
    }
  }
  return Object.freeze(problems);
}

/** OPEN CRITICAL and HIGH findings; any of them means the audit package is not ready for a licence application. */
export function openCriticalHighFindings(tracker: SkyreyFindingsTracker): readonly SkyreyFinding[] {
  return Object.freeze(
    tracker.findings.filter((f) => f.status === 'OPEN' && (f.severity === 'CRITICAL' || f.severity === 'HIGH')),
  );
}
