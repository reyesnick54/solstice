import { ENVIRONMENT } from '@solstice/config';

export const NEXUS_SFF3_048_REFERENCE = 'SFF3-048' as const;

export const NEXUS_PROTOCOL_SPEC_VERSION = 'sunrey.nexus.protocol.v1.0.0-rc1' as const;

export const NEXUS_INFRASTRUCTURE_RC_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-infrastructure-release-candidate',
  schemaVersion: 'sunrey.nexus.infrastructure-rc.v1',
  reference: NEXUS_SFF3_048_REFERENCE,
  family: 'NEXUS' as const,
  protocolSpecificationVersion: NEXUS_PROTOCOL_SPEC_VERSION,
  environment: ENVIRONMENT,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayMintNativeAssets: false,
  mayOperateRelayCryptocurrency: false,
  mayDecryptCustomerPlaintextAtRelay: false,
  liveConnectivityEnabled: false,
  productionActivated: false,
  extendsOwners: Object.freeze([
    'packages/identity/src/nexus',
    'packages/sovereign-financial-fabric/src/nexus/messaging',
    'packages/sovereign-financial-fabric/src/nexus/relay-fabric',
    'packages/sovereign-financial-fabric/src/nexus/message-replication',
    'packages/sovereign-financial-fabric/src/nexus/sovereign-inbox',
    'packages/sovereign-financial-fabric/src/nexus/economic-message-protocol',
    'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent',
    'packages/sunrey-sdk',
    'services/api',
  ]),
});

export const NEXUS_INFRASTRUCTURE_RC_POSTURE = Object.freeze({
  simulationOnly: ENVIRONMENT === 'simulation',
  productionActivated: false,
  relayNetworkLive: false,
  nodeControlIndependence: 'SIMULATED_THREE_RELAY_FIXTURES' as const,
  claimsRfc9420Interoperability: false,
  mlsLibrary: 'SUNREY_NEXUS_MLS_SIMULATION_V1',
  downgradeToInsecureProtocolForbidden: true,
});