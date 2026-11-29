import type { Sff3CorrelationId } from '../../correlation/index.ts';

export const NEXUS_RELAY_PROTOCOL_VERSIONS = Object.freeze(['nexus-relay/1.0.0'] as const);
export type NexusRelayProtocolVersion = (typeof NEXUS_RELAY_PROTOCOL_VERSIONS)[number];

export type NexusRelayOperationalStatus =
  | 'ADMITTED'
  | 'SUSPENDED'
  | 'REVOKED'
  | 'DRAINING';

export type NexusRelaySecurityQualification = 'QUALIFIED' | 'PROBATION' | 'DISQUALIFIED';

export type NexusRelayEndpoint = {
  readonly transport: 'SIMULATED_QUIC' | 'SIMULATED_WEBSOCKET';
  readonly host: string;
  readonly port: number;
  readonly tlsRequired: true;
};

export type NexusRelayServiceCapabilities = {
  readonly storeAndForward: true;
  readonly relayToRelay: true;
  readonly offlineDelivery: true;
  readonly deliveryAcknowledgement: true;
  readonly maxMessageBytes: number;
  readonly maxPendingBytes: number;
  readonly maxConnections: number;
};

export type NexusRelayDataResidency = {
  readonly regionCode: string;
  readonly dataSovereigntyRef: string;
};

export type NexusRelayRetentionPolicy = {
  readonly pendingMaxAgeMs: number;
  readonly auditMetadataMaxAgeMs: number;
};

export type NexusRelayAvailabilitySample = {
  readonly observedAt: string;
  readonly healthy: boolean;
  readonly latencyP50Ms: number;
};

export type RelayOperatorRecord = {
  readonly relayId: string;
  readonly operatorIdentityRef: string;
  readonly endpoints: readonly NexusRelayEndpoint[];
  readonly protocolVersions: readonly NexusRelayProtocolVersion[];
  readonly jurisdictions: readonly string[];
  readonly capabilities: NexusRelayServiceCapabilities;
  readonly securityQualification: NexusRelaySecurityQualification;
  readonly availabilityHistory: readonly NexusRelayAvailabilitySample[];
  readonly dataResidency: NexusRelayDataResidency;
  readonly retention: NexusRelayRetentionPolicy;
  readonly operationalStatus: NexusRelayOperationalStatus;
  readonly admissionEvidenceRef: string;
  readonly revocationEvidenceRef?: string;
};

export type PrivacyPreservingPeerRecord = {
  readonly peerServiceId: string;
  readonly authenticatedEndpointDigest: string;
  readonly protocolVersion: NexusRelayProtocolVersion;
  readonly jurisdictionRef: string;
  readonly expiresAt: string;
};

export type RelaySelectionCriteria = {
  readonly requiredProtocol: NexusRelayProtocolVersion;
  readonly jurisdictionRef: string;
  readonly dataResidencyRegion: string;
  readonly preferOperatorDiversity: boolean;
  readonly maxLatencyP50Ms: number;
};

export type RelaySelectionCandidate = {
  readonly relay: RelayOperatorRecord;
  readonly score: number;
  readonly reasons: readonly string[];
};

export type DeliveryAcknowledgement = {
  readonly envelopeId: string;
  readonly relayId: string;
  readonly deliveredAt: string;
  /** Explicitly not a financial authorization signal. */
  readonly financialAuthorization: false;
};

export type NexusRelayFailure =
  | { readonly code: 'UNAUTHORIZED'; readonly message: string }
  | { readonly code: 'RELAY_REVOKED'; readonly message: string }
  | { readonly code: 'ENVELOPE_MALFORMED'; readonly message: string }
  | { readonly code: 'ENVELOPE_EXPIRED'; readonly message: string }
  | { readonly code: 'DUPLICATE_DETECTED'; readonly message: string }
  | { readonly code: 'RATE_LIMITED'; readonly message: string }
  | { readonly code: 'QUOTA_EXCEEDED'; readonly message: string }
  | { readonly code: 'REPLAY_DETECTED'; readonly message: string }
  | { readonly code: 'RELAY_UNAVAILABLE'; readonly message: string }
  | { readonly code: 'PARTITION'; readonly message: string }
  | { readonly code: 'STORAGE_FULL'; readonly message: string };

export type NexusRelayHealthReport = {
  readonly relayId: string;
  readonly asOf: string;
  readonly healthy: boolean;
  readonly protocolVersion: NexusRelayProtocolVersion;
  readonly pendingCount: number;
  readonly pendingBytes: number;
  readonly connectionCount: number;
  readonly upstreamRelayCount: number;
  readonly transportP50Ms: number;
};

export type NexusRelayTopologyMetrics = {
  readonly asOf: string;
  readonly relayCount: number;
  readonly admittedRelayCount: number;
  readonly edgeCount: number;
  readonly partitionDetected: boolean;
};