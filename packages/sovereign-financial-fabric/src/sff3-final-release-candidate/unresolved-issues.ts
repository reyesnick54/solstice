export type UnresolvedIssueRegister = {
  readonly schemaVersion: 'sff3-060-unresolved-issues-v1';
  readonly issues: readonly {
    readonly id: string;
    readonly category:
      | 'TECHNICAL'
      | 'SECURITY'
      | 'PERFORMANCE'
      | 'EXTERNAL_INTEGRATION'
      | 'FRONTEND'
      | 'AUDIT'
      | 'INFRASTRUCTURE'
      | 'LICENSING'
      | 'PARTNER';
    readonly severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    readonly description: string;
    readonly releaseBlocking: boolean;
  }[];
};

export const SFF3_UNRESOLVED_ISSUE_REGISTER: UnresolvedIssueRegister = Object.freeze({
  schemaVersion: 'sff3-060-unresolved-issues-v1',
  issues: Object.freeze([
    issue('SEC-001', 'SECURITY', 'HIGH', 'Independent third-party security audit not completed', false),
    issue('REG-001', 'LICENSING', 'HIGH', 'Corridor-specific regulatory licenses not obtained', false),
    issue('INF-001', 'INFRASTRUCTURE', 'MEDIUM', 'Remote Hetzner sandbox deployment not re-qualified in this CI run', false),
    issue('FE-001', 'FRONTEND', 'MEDIUM', 'Several enterprise capabilities lack full Lovable frontend integration', false),
    issue('PQC-001', 'SECURITY', 'MEDIUM', 'Post-quantum migration experimental; not production-qualified', false),
    issue('EXT-001', 'EXTERNAL_INTEGRATION', 'HIGH', 'Live banking and stablecoin providers remain fixture adapters', false),
    issue('TECH-001', 'TECHNICAL', 'LOW', 'SFF3-005/006/007 lack dedicated acceptance tests; covered via ATLAS integration paths', false),
    issue('PERF-001', 'PERFORMANCE', 'LOW', 'Full performance benchmarks not re-run as part of every PR', false),
  ]),
});

function issue(
  id: string,
  category: UnresolvedIssueRegister['issues'][number]['category'],
  severity: UnresolvedIssueRegister['issues'][number]['severity'],
  description: string,
  releaseBlocking: boolean,
): UnresolvedIssueRegister['issues'][number] {
  return Object.freeze({ id, category, severity, description, releaseBlocking });
}