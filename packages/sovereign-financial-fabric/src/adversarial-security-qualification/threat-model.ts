import type { ThreatControlMapping } from './types.ts';

const THREAT_ACTORS = Object.freeze([
  'EXTERNAL_MALICIOUS_ACTOR',
  'COMPROMISED_CUSTOMER_DEVICE',
  'COMPROMISED_INSTITUTIONAL_CREDENTIALS',
  'COMPROMISED_AI_AGENT',
  'MALICIOUS_ECONOMIC_COUNTERPARTY',
  'MALICIOUS_RELAY_OPERATOR',
  'COMPROMISED_MACHINE_IDENTITY',
  'UNTRUSTED_FINANCIAL_PROVIDER',
  'MALICIOUS_INSIDER',
  'SOFTWARE_SUPPLY_CHAIN_COMPROMISE',
  'NETWORK_DISRUPTION',
  'CROSS_TENANT_ACCESS',
] as const);

export type Sff3ThreatActor = (typeof THREAT_ACTORS)[number];

export function listSff3ThreatActors(): readonly Sff3ThreatActor[] {
  return THREAT_ACTORS;
}

export function buildSff3ThreatModel(): readonly ThreatControlMapping[] {
  return Object.freeze([
    Object.freeze({
      threatId: 'SFF3-TM-001',
      actorClass: 'EXTERNAL_MALICIOUS_ACTOR',
      assets: Object.freeze(['Execution Authority', 'Ledger journals', 'Custody liabilities']),
      trustBoundary: 'Public API → Kernel → AuthorityIssuer → Ledger',
      requiredPrivileges: Object.freeze(['Signed Execution Authority', 'Valid ActorContext']),
      interfaces: Object.freeze(['services/api', 'services/accounts', 'Kernel.submit']),
      preventiveControls: Object.freeze(['Kernel six proofs', 'HMAC Execution Authority', 'check-kernel-gating.mjs']),
      detectiveControls: Object.freeze(['Evidence Vault hash chain', 'market-surveillance alerts']),
      recoveryControls: Object.freeze(['Compensating journal entries', 'Authority revocation']),
      verificationEvidence: Object.freeze([
        'tests/phase-1-exit-criterion.test.ts',
        'financial-authorization-suite',
        'scripts/check-kernel-gating.mjs',
      ]),
    }),
    Object.freeze({
      threatId: 'SFF3-TM-002',
      actorClass: 'COMPROMISED_AI_AGENT',
      assets: Object.freeze(['Customer mandates', 'Agent proposals', 'HIN descriptors']),
      trustBoundary: 'Agent runtime → ProposalGate → Kernel (no direct EA)',
      requiredPrivileges: Object.freeze(['Bounded mandate token', 'Human approval for high risk']),
      interfaces: Object.freeze(['packages/sunrey-agent', 'ProposalGate', 'institutional-firewall']),
      preventiveControls: Object.freeze([
        'Agent cannot import ExecutionAuthority',
        'ALLOW means proposal only for agent-originated intents',
      ]),
      detectiveControls: Object.freeze(['Agent security incident runbook', 'mandate budget counters']),
      recoveryControls: Object.freeze(['Mandate revocation', 'credential rotation']),
      verificationEvidence: Object.freeze([
        'packages/sunrey-agent/src/adversarial.test.ts',
        'tests/sff3-015-atlas-agent-financial-firewall.test.ts',
      ]),
    }),
    Object.freeze({
      threatId: 'SFF3-TM-003',
      actorClass: 'MALICIOUS_RELAY_OPERATOR',
      assets: Object.freeze(['NEXUS ciphertext', 'Economic message metadata']),
      trustBoundary: 'Relay fabric → E2E encryption → Economic Communication Firewall',
      requiredPrivileges: Object.freeze(['Relay operator credential', 'No custody or EA keys']),
      interfaces: Object.freeze(['nexus/relay-fabric', 'nexus/messaging', 'ECF']),
      preventiveControls: Object.freeze(['Relay-opaque delivery', 'ECF message-to-action rules', 'downgrade forbidden']),
      detectiveControls: Object.freeze(['Abuse reporting', 'replay nonce store']),
      recoveryControls: Object.freeze(['Credential revocation', 'multi-relay failover']),
      verificationEvidence: Object.freeze([
        'runEcfAdversarialScenarios',
        'tests/sff3-048-nexus-infrastructure-release-candidate.test.ts',
      ]),
    }),
    Object.freeze({
      threatId: 'SFF3-TM-004',
      actorClass: 'UNTRUSTED_FINANCIAL_PROVIDER',
      assets: Object.freeze(['PRISM settlement', 'External stablecoin admission', 'FX quotes']),
      trustBoundary: 'Provider callback → PRISM firewall → Kernel',
      requiredPrivileges: Object.freeze(['Certified provider profile', 'Sandbox transport only']),
      interfaces: Object.freeze(['packages/payments/src/prism', 'provider callbacks']),
      preventiveControls: Object.freeze(['SFF3-019 sovereign asset firewall', 'fixture transports only', 'LIVE_* false']),
      detectiveControls: Object.freeze(['Provider conformance sandbox', 'payment webhook normalization']),
      recoveryControls: Object.freeze(['Provider quarantine', 'route rescoring']),
      verificationEvidence: Object.freeze(['tests/sff3-019-prism-sovereign-asset-firewall.test.ts']),
    }),
    Object.freeze({
      threatId: 'SFF3-TM-005',
      actorClass: 'CROSS_TENANT_ACCESS',
      assets: Object.freeze(['Institutional accounts', 'Identity sessions', 'HIN subject data']),
      trustBoundary: 'Identity layer → tenant scope → service handlers',
      requiredPrivileges: Object.freeze(['Tenant-bound session', 'Scoped resource IDs']),
      interfaces: Object.freeze(['services/identity', 'services/api', 'Human Information Network']),
      preventiveControls: Object.freeze(['IDOR tests', 'tenant isolation in HIN policy']),
      detectiveControls: Object.freeze(['security events', 'authorization.test.ts']),
      recoveryControls: Object.freeze(['Session revocation', 'institution credential rotation']),
      verificationEvidence: Object.freeze([
        'tests/wave-7-prompt-28-privileged-security.test.ts',
        'packages/information-market/src/network-adversarial.test.ts',
      ]),
    }),
    Object.freeze({
      threatId: 'SFF3-TM-006',
      actorClass: 'SOFTWARE_SUPPLY_CHAIN_COMPROMISE',
      assets: Object.freeze(['CI pipeline', 'npm lockfile', 'container images']),
      trustBoundary: 'Developer → CI → artifact registry',
      requiredPrivileges: Object.freeze(['Maintainer merge rights', 'Workflow secrets']),
      interfaces: Object.freeze(['.github/workflows', 'package-lock.json', 'Dockerfile']),
      preventiveControls: Object.freeze(['JSON merge integrity', 'secret scan', 'npm audit moderate+']),
      detectiveControls: Object.freeze(['SBOM generation', 'architectural linter']),
      recoveryControls: Object.freeze(['Artifact rollback', 'key rotation']),
      verificationEvidence: Object.freeze(['scripts/security-assurance.mjs', 'scripts/check-merge-integrity.mjs']),
    }),
  ]);
}