export const NEXUS_PROTOCOL_GOVERNANCE_SCHEMA = 'sunrey.nexus.protocol-governance.v1' as const;

export type NexusProtocolVersionPolicy = {
  readonly schemaVersion: typeof NEXUS_PROTOCOL_GOVERNANCE_SCHEMA;
  readonly minimumSupportedMessagingVersion: string;
  readonly minimumSupportedEmpVersion: string;
  readonly minimumSupportedRelayEnvelopeVersion: string;
  readonly deprecatedVersions: readonly string[];
  readonly securityCriticalUpgradeRefs: readonly string[];
  readonly backwardCompatibilityPolicy: 'STRICT_NO_DOWNGRADE';
  readonly unsupportedClientHandling: 'REFUSE_WITH_MIGRATION_HINT';
};

export const DEFAULT_NEXUS_PROTOCOL_VERSION_POLICY: NexusProtocolVersionPolicy = Object.freeze({
  schemaVersion: NEXUS_PROTOCOL_GOVERNANCE_SCHEMA,
  minimumSupportedMessagingVersion: 'sunrey.nexus.messaging.simulation.v1',
  minimumSupportedEmpVersion: 'sunrey.sff3.emp.v1',
  minimumSupportedRelayEnvelopeVersion: 'nexus-relay/1.0.0',
  deprecatedVersions: Object.freeze(['sunrey.nexus.messaging.preview.v0', 'nexus-relay/0.9.0']),
  securityCriticalUpgradeRefs: Object.freeze(['docs/architecture/nexus/SFF3-036_NEXUS_E2E_ENCRYPTION.md']),
  backwardCompatibilityPolicy: 'STRICT_NO_DOWNGRADE',
  unsupportedClientHandling: 'REFUSE_WITH_MIGRATION_HINT',
});

export type ProtocolNegotiationResult =
  | { readonly outcome: 'ACCEPT'; readonly effectiveVersion: string }
  | { readonly outcome: 'REFUSE'; readonly code: 'DOWNGRADE_FORBIDDEN' | 'UNSUPPORTED_VERSION' | 'DEPRECATED'; readonly migrationHint: string };

export function negotiateNexusProtocolVersion(input: {
  readonly clientMessagingVersion: string;
  readonly clientEmpVersion: string;
  readonly clientRelayVersion: string;
  readonly policy?: NexusProtocolVersionPolicy;
}): ProtocolNegotiationResult {
  const policy = input.policy ?? DEFAULT_NEXUS_PROTOCOL_VERSION_POLICY;

  if (policy.deprecatedVersions.includes(input.clientMessagingVersion)) {
    return Object.freeze({
      outcome: 'REFUSE',
      code: 'DEPRECATED',
      migrationHint: `Upgrade to ${policy.minimumSupportedMessagingVersion}`,
    });
  }

  const messagingRank = versionRank(input.clientMessagingVersion);
  const minimumMessagingRank = versionRank(policy.minimumSupportedMessagingVersion);
  if (messagingRank < minimumMessagingRank) {
    return Object.freeze({
      outcome: 'REFUSE',
      code: 'DOWNGRADE_FORBIDDEN',
      migrationHint: policy.minimumSupportedMessagingVersion,
    });
  }

  if (!input.clientEmpVersion.startsWith('sunrey.sff3.emp')) {
    return Object.freeze({
      outcome: 'REFUSE',
      code: 'UNSUPPORTED_VERSION',
      migrationHint: policy.minimumSupportedEmpVersion,
    });
  }

  if (!input.clientRelayVersion.startsWith('nexus-relay/')) {
    return Object.freeze({
      outcome: 'REFUSE',
      code: 'UNSUPPORTED_VERSION',
      migrationHint: policy.minimumSupportedRelayEnvelopeVersion,
    });
  }

  return Object.freeze({
    outcome: 'ACCEPT',
    effectiveVersion: input.clientMessagingVersion,
  });
}

function versionRank(version: string): number {
  if (version.includes('preview') || version.endsWith('.v0')) return 0;
  if (version.includes('simulation')) return 2;
  return 1;
}