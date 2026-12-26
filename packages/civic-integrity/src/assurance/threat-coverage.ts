import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { loadRemediationTracker } from './remediation-tracker.ts';

const THREAT_DOCS = [
  'docs/architecture/threat-models/SKYREY_CIP_CORE_THREAT_MODEL.md',
  'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md',
] as const;

const TEST_PATH = /`((?:packages|tests)\/[^`]+\.test\.ts)`/g;

export type ThreatCoverageRow = Readonly<{
  readonly threatDoc: string;
  readonly testPath: string;
  readonly exists: boolean;
  readonly waived: boolean;
  readonly waiverFindingId: string | null;
}>;

export type ThreatCoverageReport = Readonly<{
  readonly schema: 'sunrey.skyrey.threat_coverage.v1';
  readonly rows: readonly ThreatCoverageRow[];
  readonly missingUnwaived: readonly string[];
}>;

function testimonyThreatTestsWaived(repoRoot: string): string | null {
  const tracker = loadRemediationTracker(repoRoot);
  const row = tracker.findings.find((f) => f.findingId === 'SKYREY-W11-GAP-001' && f.status === 'ACCEPTED_RISK');
  return row?.findingId ?? null;
}

export function evaluateThreatCoverage(repoRoot: string): ThreatCoverageReport {
  const rows: ThreatCoverageRow[] = [];

  for (const rel of THREAT_DOCS) {
    const absolute = join(repoRoot, rel);
    const text = readFileSync(absolute, 'utf8');
    const seen = new Set<string>();
    for (const match of text.matchAll(TEST_PATH)) {
      const testPath = match[1]!;
      if (seen.has(testPath)) {
        continue;
      }
      seen.add(testPath);
      const exists = existsSync(join(repoRoot, testPath));
      const testimonyWaiver = testimonyThreatTestsWaived(repoRoot);
      const waiverFindingId =
        testimonyWaiver && testPath.includes('/wave10-threat-') ? testimonyWaiver : null;
      rows.push(
        Object.freeze({
          threatDoc: rel,
          testPath,
          exists,
          waived: waiverFindingId !== null,
          waiverFindingId,
        }),
      );
    }
  }

  rows.sort((a, b) => (a.testPath < b.testPath ? -1 : a.testPath > b.testPath ? 1 : a.threatDoc.localeCompare(b.threatDoc)));

  const missingUnwaived = rows
    .filter((row) => !row.exists && !row.waived)
    .map((row) => row.testPath);

  return Object.freeze({
    schema: 'sunrey.skyrey.threat_coverage.v1',
    rows: Object.freeze(rows),
    missingUnwaived: Object.freeze(missingUnwaived),
  });
}

export function assertThreatCoverage(repoRoot: string): void {
  const report = evaluateThreatCoverage(repoRoot);
  if (report.missingUnwaived.length > 0) {
    throw new Error(`skyrey threat coverage missing tests: ${report.missingUnwaived.join(', ')}`);
  }
}