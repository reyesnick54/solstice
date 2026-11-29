export const NEXUS_NETWORK_GOVERNANCE_SCHEMA = 'sunrey.nexus.network-governance.v1' as const;

export type NexusOperatorAdmissionCriteria = {
  readonly minimumSecurityQualificationRef: string;
  readonly supportedProtocolVersions: readonly string[];
  readonly independentKeyCustodyRequired: true;
  readonly sunReyCustodyKeysForbidden: true;
  readonly customerPlaintextAccessForbidden: true;
};

export type NexusOperatorServiceLevel = {
  readonly targetAvailabilityRatio: number;
  readonly deliveryReliabilityTarget: number;
  readonly replicationLatencyP95Ms: number;
  readonly protocolComplianceAuditIntervalDays: number;
};

export type NexusDataHandlingObligations = {
  readonly storeCiphertextOnly: true;
  readonly retentionObligationRef: string;
  readonly abuseReportingEndpointRef: string;
  readonly incidentResponseObligationRef: string;
  readonly metadataMinimizationRequired: true;
};

export type NexusOperatorGovernanceRecord = {
  readonly operatorRef: string;
  readonly relayRefs: readonly string[];
  readonly admission: NexusOperatorAdmissionCriteria;
  readonly serviceLevel: NexusOperatorServiceLevel;
  readonly dataHandling: NexusDataHandlingObligations;
  readonly governanceApprovalRef: string;
  readonly status: 'QUALIFIED_SIMULATION' | 'SUSPENDED' | 'REVOKED';
  readonly suspendedAt: string | null;
  readonly revocationReason: string | null;
};

export type NexusNetworkGovernanceRegistrySnapshot = {
  readonly schemaVersion: typeof NEXUS_NETWORK_GOVERNANCE_SCHEMA;
  readonly minimumSupportedProtocolVersion: string;
  readonly deprecatedProtocolVersions: readonly string[];
  readonly operators: readonly NexusOperatorGovernanceRecord[];
};

export const DEFAULT_NEXUS_GOVERNANCE_POLICY = Object.freeze({
  minimumSupportedProtocolVersion: 'sunrey.nexus.messaging.simulation.v1',
  deprecatedProtocolVersions: Object.freeze(['sunrey.nexus.messaging.preview.v0']),
  admission: Object.freeze({
    minimumSecurityQualificationRef: 'nexus:relay-security-qualification:v1',
    supportedProtocolVersions: Object.freeze([
      'sunrey.nexus.messaging.simulation.v1',
      'nexus-relay/1.0.0',
      'sunrey.sff3.emp.v1',
    ]),
    independentKeyCustodyRequired: true,
    sunReyCustodyKeysForbidden: true,
    customerPlaintextAccessForbidden: true,
  }),
  serviceLevel: Object.freeze({
    targetAvailabilityRatio: 0.995,
    deliveryReliabilityTarget: 0.99,
    replicationLatencyP95Ms: 2500,
    protocolComplianceAuditIntervalDays: 90,
  }),
  dataHandling: Object.freeze({
    storeCiphertextOnly: true,
    retentionObligationRef: 'nexus-replication-default-v1',
    abuseReportingEndpointRef: 'https://simulation.sunrey.dev/nexus/abuse-report',
    incidentResponseObligationRef: 'docs/operations/sff3-048-nexus-sandbox-deployment.md#incident-response',
    metadataMinimizationRequired: true,
  }),
});

export class NexusNetworkGovernanceRegistry {
  readonly #operators = new Map<string, NexusOperatorGovernanceRecord>();

  registerQualifiedOperator(input: {
    readonly operatorRef: string;
    readonly relayRefs: readonly string[];
    readonly governanceApprovalRef: string;
    readonly nowUtc: string;
  }): NexusOperatorGovernanceRecord {
  const record: NexusOperatorGovernanceRecord = Object.freeze({
      operatorRef: input.operatorRef,
      relayRefs: Object.freeze([...input.relayRefs]),
      admission: { ...DEFAULT_NEXUS_GOVERNANCE_POLICY.admission },
      serviceLevel: { ...DEFAULT_NEXUS_GOVERNANCE_POLICY.serviceLevel },
      dataHandling: { ...DEFAULT_NEXUS_GOVERNANCE_POLICY.dataHandling },
      governanceApprovalRef: input.governanceApprovalRef,
      status: 'QUALIFIED_SIMULATION',
      suspendedAt: null,
      revocationReason: null,
    });
    this.#operators.set(input.operatorRef, record);
    return record;
  }

  suspendOperator(operatorRef: string, suspendedAt: string, reason: string): NexusOperatorGovernanceRecord | null {
    const existing = this.#operators.get(operatorRef);
    if (!existing) return null;
    const updated: NexusOperatorGovernanceRecord = Object.freeze({
      ...existing,
      status: 'SUSPENDED',
      suspendedAt,
      revocationReason: reason,
    });
    this.#operators.set(operatorRef, updated);
    return updated;
  }

  revokeOperator(operatorRef: string, reason: string): NexusOperatorGovernanceRecord | null {
    const existing = this.#operators.get(operatorRef);
    if (!existing) return null;
    const updated: NexusOperatorGovernanceRecord = Object.freeze({
      ...existing,
      status: 'REVOKED',
      revocationReason: reason,
    });
    this.#operators.set(operatorRef, updated);
    return updated;
  }

  snapshot(): NexusNetworkGovernanceRegistrySnapshot {
    return Object.freeze({
      schemaVersion: NEXUS_NETWORK_GOVERNANCE_SCHEMA,
      minimumSupportedProtocolVersion: DEFAULT_NEXUS_GOVERNANCE_POLICY.minimumSupportedProtocolVersion,
      deprecatedProtocolVersions: DEFAULT_NEXUS_GOVERNANCE_POLICY.deprecatedProtocolVersions,
      operators: Object.freeze([...this.#operators.values()]),
    });
  }
}