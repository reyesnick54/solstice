import { existsSync } from 'node:fs';

import { createThreeRelaySandboxNetwork } from '../relay-fabric/simulator.ts';
import { NexusRelayAdmissionController, DEFAULT_NEXUS_RELAY_ADMISSION_POLICY } from '../relay-fabric/admission.ts';
import { FIXTURE_RELAY_INSTANCES } from '../relay-fabric/fixtures.ts';
import { NEXUS_INFRASTRUCTURE_RC_POSTURE } from './constants.ts';
import { DEFAULT_NEXUS_PROTOCOL_VERSION_POLICY } from './protocol-version-governance.ts';

export const NEXUS_RELAY_TOOLKIT_SCHEMA = 'sunrey.nexus.relay-operator-toolkit.v1' as const;

export type RelayToolkitValidationResult = {
  readonly ok: boolean;
  readonly issues: readonly string[];
  readonly supportedProtocolVersions: readonly string[];
  readonly nodeControlMode: typeof NEXUS_INFRASTRUCTURE_RC_POSTURE.nodeControlIndependence;
};

export type RelayOperatorToolkitPlan = {
  readonly schemaVersion: typeof NEXUS_RELAY_TOOLKIT_SCHEMA;
  readonly installSteps: readonly string[];
  readonly configurationChecklist: readonly string[];
  readonly healthMonitoringEndpoints: readonly string[];
  readonly backupRecoveryRefs: readonly string[];
  readonly credentialRotationPolicyRef: string;
  readonly upgradePolicyRef: string;
  readonly operatorRemovalProcedureRef: string;
};

export const DEFAULT_RELAY_OPERATOR_TOOLKIT_PLAN: RelayOperatorToolkitPlan = Object.freeze({
  schemaVersion: NEXUS_RELAY_TOOLKIT_SCHEMA,
  installSteps: Object.freeze([
    'Clone solstice and checkout the NEXUS RC release SHA',
    'npm ci at repository root',
    'Configure operator identity via packages/identity NEXUS SEI enrollment (simulation fixtures)',
    'Register relay in RelayOperatorRegistry with governance approval ref',
    'Validate admission policy via NexusRelayAdmissionController',
    'Start in-process NexusRelayNode against simulation transport only',
  ]),
  configurationChecklist: Object.freeze([
    'ENVIRONMENT remains simulation',
    'No LIVE_* flags enabled',
    'Relay stores ciphertext envelopes only',
    'Rate limits and storage quotas configured',
    'Replication policy ref set to nexus-replication-default-v1',
    'Supported protocol versions include minimum messaging version',
  ]),
  healthMonitoringEndpoints: Object.freeze(['relay:metrics:uptime', 'relay:metrics:delivery', 'relay:metrics:replication']),
  backupRecoveryRefs: Object.freeze([
    'docs/operations/sff3-048-nexus-sandbox-deployment.md#backup',
    'packages/sovereign-financial-fabric/src/nexus/message-replication',
  ]),
  credentialRotationPolicyRef: 'packages/identity/src/nexus/device-lifecycle.ts',
  upgradePolicyRef: 'docs/nexus/sff3-048-nexus-infrastructure-release-candidate.md#protocol-upgrades',
  operatorRemovalProcedureRef: 'docs/nexus/sff3-048-nexus-infrastructure-release-candidate.md#operator-revocation',
});

export function validateRelayOperatorConfiguration(repoRoot: string): RelayToolkitValidationResult {
  const issues: string[] = [];
  const relayOwner = 'packages/sovereign-financial-fabric/src/nexus/relay-fabric';
  if (!existsSync(`${repoRoot}/${relayOwner}/relay-node.ts`)) {
    issues.push('relay-node runtime missing');
  }
  const admission = new NexusRelayAdmissionController(DEFAULT_NEXUS_RELAY_ADMISSION_POLICY);
  for (const relay of FIXTURE_RELAY_INSTANCES) {
    const refusal = admission.admitRelayOperator(relay);
    if (refusal) {
      issues.push(`fixture relay ${relay.relayId} failed admission: ${refusal.code}`);
    }
  }
  try {
    const network = createThreeRelaySandboxNetwork();
    if (network.mesh.list().length < 3) {
      issues.push('three-relay sandbox failed to initialize');
    }
  } catch (error) {
    issues.push(`sandbox network error: ${error instanceof Error ? error.message : String(error)}`);
  }
  return Object.freeze({
    ok: issues.length === 0,
    issues: Object.freeze(issues),
    supportedProtocolVersions: Object.freeze([
      DEFAULT_NEXUS_PROTOCOL_VERSION_POLICY.minimumSupportedMessagingVersion,
      DEFAULT_NEXUS_PROTOCOL_VERSION_POLICY.minimumSupportedRelayEnvelopeVersion,
    ]),
    nodeControlMode: NEXUS_INFRASTRUCTURE_RC_POSTURE.nodeControlIndependence,
  });
}

export function describeThirdPartyRelayIsolation(): {
  readonly relayMayAccessSunReyCustodyKeys: false;
  readonly relayMayAccessFinancialDatabases: false;
  readonly relayMayAccessCustomerPlaintext: false;
  readonly relayStores: 'ciphertext_envelopes_only';
} {
  return Object.freeze({
    relayMayAccessSunReyCustodyKeys: false,
    relayMayAccessFinancialDatabases: false,
    relayMayAccessCustomerPlaintext: false,
    relayStores: 'ciphertext_envelopes_only',
  });
}