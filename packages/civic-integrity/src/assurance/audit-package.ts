import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { commitCanonical } from '@solstice/sunrey-chain';

import { buildCounselPacks } from './counsel-packs.ts';
import { buildCapabilityStateProof } from './capability-state-proof.ts';
import { evaluateThreatCoverage } from './threat-coverage.ts';
import { loadRemediationTracker, remediationTrackerDigest } from './remediation-tracker.ts';
import { reportBodyDigest } from './canonical-report.ts';

export const AUDIT_PACKAGE_SCHEMA = 'sunrey.skyrey.external_audit_package.v1' as const;

const AUDIT_MANIFEST_PATHS = [
  'docs/architecture/adr/ADR-0053-civic-integrity-protocol.md',
  'docs/architecture/adr/ADR-0055-skyrey-wave7-privacy-plane.md',
  'docs/architecture/adr/ADR-0057-skyrey-civic-api-platform.md',
  'docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md',
  'docs/architecture/SKYREY_WAVE7_PRIVACY.md',
  'docs/architecture/SKYREY_WAVE8_MEASURES.md',
  'docs/architecture/SKYREY_WAVE9_API_PLATFORM.md',
  'docs/architecture/SKYREY_WAVE10_TESTIMONY_VAULT.md',
  'docs/architecture/threat-models/SKYREY_CIP_CORE_THREAT_MODEL.md',
  'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md',
  'docs/assurance/fuzz-targets.md',
  'docs/assurance/chunk-56-fuzzing.md',
  'packages/civic-integrity/README.md',
] as const;

function sha256File(repoRoot: string, rel: string): string {
  const bytes = readFileSync(join(repoRoot, rel));
  return createHash('sha256').update(bytes).digest('hex');
}

export type ExternalAuditPackage = Readonly<{
  readonly schema: typeof AUDIT_PACKAGE_SCHEMA;
  readonly packageId: string;
  readonly purpose: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly artifacts: readonly Readonly<{
    readonly path: string;
    readonly sha256: string;
  }>[];
  readonly threatCoverageDigest: string;
  readonly remediationTrackerDigest: string;
  readonly capabilityStateDigest: string;
  readonly counselPackDigests: readonly string[];
  readonly limitations: readonly string[];
  readonly digest: string;
}>;

export function buildExternalAuditPackage(repoRoot: string): ExternalAuditPackage {
  const artifacts = AUDIT_MANIFEST_PATHS.map((path) =>
    Object.freeze({
      path,
      sha256: sha256File(repoRoot, path),
    }),
  ).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const threatCoverageDigest = reportBodyDigest(evaluateThreatCoverage(repoRoot) as unknown as Record<string, unknown>);
  const tracker = loadRemediationTracker(repoRoot);
  const capabilityStateDigest = buildCapabilityStateProof().digest;
  const counselPackDigests = buildCounselPacks(repoRoot)
    .map((pack) => pack.digest)
    .sort();

  const body = {
    schema: AUDIT_PACKAGE_SCHEMA,
    packageId: 'skyrey-cip-wave0-11-engineering',
    purpose: 'External audit scope manifest (engineering artifacts only; not an audit report)',
    legalReviewState: 'RESEARCH_REQUIRED' as const,
    artifacts,
    threatCoverageDigest,
    remediationTrackerDigest: remediationTrackerDigest(tracker),
    capabilityStateDigest,
    counselPackDigests,
    limitations: Object.freeze([
      'No independent auditor attestation is included',
      'Fuzz results are smoke-profile unless extended qualification is run',
      'Formal results are model checked within stated bounds only',
      'Nothing herein activates LIVE_* flags or testimony vault',
    ]),
  };

  return Object.freeze({
    ...body,
    digest: reportBodyDigest(body),
  });
}

export function writeExternalAuditPackage(repoRoot: string, pack: ExternalAuditPackage): string {
  const rel = 'docs/assurance/skyrey-audit-package.json';
  writeFileSync(join(repoRoot, rel), `${commitCanonical(pack)}\n`, 'utf8');
  return rel;
}