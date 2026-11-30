import type { Sff30TruthAudit } from './truth-audit.ts';
import { SFF3_FINAL_RC_POSTURE } from './constants.ts';

export type ReleaseQualificationRow = {
  readonly domain: string;
  readonly status: 'QUALIFIED' | 'QUALIFIED_WITH_LIMITATIONS' | 'BLOCKED';
  readonly evidence: string;
  readonly limitations: readonly string[];
};

export type Sff30ReleaseQualificationMatrix = {
  readonly schemaVersion: 'sff3-060-release-qualification-matrix-v1';
  readonly releaseCandidateDesignation: 'SANDBOX_RC' | 'BLOCKED';
  readonly rows: readonly ReleaseQualificationRow[];
  readonly releaseBlockingDefects: readonly string[];
};

export function buildSff30ReleaseQualificationMatrix(truth: Sff30TruthAudit): Sff30ReleaseQualificationMatrix {
  const blocking: string[] = [];
  if (truth.summary.notImplemented > 0) {
    blocking.push(`${truth.summary.notImplemented} work packages not implemented`);
  }
  if (!SFF3_FINAL_RC_POSTURE.simulationOnly) {
    blocking.push('ENVIRONMENT is not simulation');
  }

  const rows: ReleaseQualificationRow[] = [
    qual('canonical-architecture', 'QUALIFIED', 'docs/architecture/constitution.md + manifest.json', []),
    qual('atlas-prism-nexus-integration', 'QUALIFIED', 'SFF3-049, SFF3-050 acceptance tests', ['Live institutional providers absent']),
    qual('native-monetary-conservation', 'QUALIFIED', 'tests/sff3-003 + ledger invariants', ['Production mainnet inactive']),
    qual('financial-double-entry', 'QUALIFIED', 'packages/ledger tests + Kernel gating', []),
    qual('customer-asset-segregation', 'QUALIFIED_WITH_LIMITATIONS', 'accounts service simulation', ['Institutional PostgreSQL DR not production-qualified']),
    qual('security-assurance', 'QUALIFIED_WITH_LIMITATIONS', 'security test suite + SFF3 firewalls', ['Independent external audit required']),
    qual('sandbox-deployment', 'QUALIFIED_WITH_LIMITATIONS', 'docs/operations/sff3-060-sandbox-deployment.md', ['Remote Hetzner sandbox credentials not available in CI']),
    qual('production-activation', 'BLOCKED', 'production-activation-gates registry', ['All regulated capabilities default disabled']),
  ];

  const designation: Sff30ReleaseQualificationMatrix['releaseCandidateDesignation'] =
    blocking.length === 0 ? 'SANDBOX_RC' : 'BLOCKED';

  return Object.freeze({
    schemaVersion: 'sff3-060-release-qualification-matrix-v1',
    releaseCandidateDesignation: designation,
    rows: Object.freeze(rows),
    releaseBlockingDefects: Object.freeze(blocking),
  });
}

function qual(
  domain: string,
  status: ReleaseQualificationRow['status'],
  evidence: string,
  limitations: readonly string[],
): ReleaseQualificationRow {
  return Object.freeze({ domain, status, evidence, limitations: Object.freeze(limitations) });
}