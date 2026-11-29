export { NEXUS_RELAY_FABRIC_CAPABILITY } from './relay-fabric/index.ts';
export * as relayFabric from './relay-fabric/index.ts';

export const SFF3_NEXUS_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-sff3-nexus',
  family: 'NEXUS' as const,
  schemaVersion: 'sunrey.sff3.nexus.v1',
  environment: 'simulation' as const,
  mayCommunicateEconomicIntent: true,
  mayNegotiateCommercialTerms: true,
  mayEncryptPayloads: true,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
});

export * from './proof-of-economic-intent/index.ts';
export {
  ECF_CAPABILITY,
  ECF_CAPABILITY_ID,
  ECF_REFERENCE,
  EconomicCommunicationFirewallService,
  runEcfAdversarialScenarios,
} from './economic-communication-firewall/index.ts';
export * as economicCommunicationFirewall from './economic-communication-firewall/index.ts';
export * from './commercial-documents/index.ts';
export { NexusCommercialDocumentsSdk, PCD_CAPABILITY_ID } from './commercial-documents/index.ts';
export * from './verified-economic-receipt/index.ts';
export * from './productive-capacity/index.ts';

export type {
  NexusActorAttestation,
  NexusEncryptedChannelPort,
  NexusEncryptedPayload,
  NexusDeliveryReceipt,
  NexusEconomicIntentEnvelope,
  NexusFinancialAuthorizationPort,
  NexusIdentityPort,
  NexusIntentWorkflowPort,
} from './ports.ts';

export * as messageReplication from './message-replication/index.ts';
export * as economicMessageProtocol from './economic-message-protocol/index.ts';
export { EMP_CAPABILITY_ID, NexusEmpSdk } from './economic-message-protocol/index.ts';
export * as machineEconomicCommunications from './machine-economic-communications/index.ts';
export {
  M2M_CAPABILITY_ID,
  NEXUS_MACHINE_ECONOMIC_COMMUNICATIONS_CAPABILITY,
  runM2mSimulationScenarios,
  runGpuClusterCommercialSimulation,
} from './machine-economic-communications/index.ts';
export * as agentNegotiation from './agent-negotiation/index.ts';
export { NEGOTIATION_CAPABILITY_ID, NexusAgentCommerceSdk } from './agent-negotiation/index.ts';
export {
  SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY,
  SovereignInboxService,
  runSovereignInboxSandboxScenarios,
  NEXUS_SOVEREIGN_INBOX_SCHEMA_VERSION,
} from './sovereign-inbox/index.ts';
export * as messaging from './messaging/index.ts';
export { NEXUS_E2E_MESSAGING_CAPABILITY, NEXUS_SFF3_036_REFERENCE } from './messaging/capability.ts';
export {
  NEXUS_PRISM_ECONOMIC_MESSAGING_PAYMENT_CAPABILITY,
  SFF3_NEXUS_050_REFERENCE,
  runAllIntegratedDemonstrations,
  buildNexusPrismEconomicIntegrationReadinessReport,
} from './economic-messaging-payment-integration/index.ts';

export {
  NEXUS_SFF3_048_REFERENCE,
  NEXUS_INFRASTRUCTURE_RC_CAPABILITY,
  buildNexusInfrastructureReleaseCandidateReadinessReport,
  buildNexusWorkPackageTruthAudit,
  runNexusInfrastructureSandboxE2e,
  runNexusProtocolConformanceSuite,
} from './infrastructure-release-candidate/index.ts';
