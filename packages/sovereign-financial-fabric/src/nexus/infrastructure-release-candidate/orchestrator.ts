import { NexusNetworkGovernanceRegistry } from './network-governance-registry.ts';
import { buildNexusInfrastructureReleaseCandidateReadinessReport } from './readiness-report.ts';
import { runNexusInfrastructureSandboxE2e } from './e2e-scenario.ts';
import { validateRelayOperatorConfiguration } from './relay-operator-toolkit.ts';

export type NexusInfrastructureReleaseCandidateRuntime = {
  readonly governance: NexusNetworkGovernanceRegistry;
  readonly readinessReport: ReturnType<typeof buildNexusInfrastructureReleaseCandidateReadinessReport>;
  readonly relayToolkitValidation: ReturnType<typeof validateRelayOperatorConfiguration>;
  readonly e2e: Awaited<ReturnType<typeof runNexusInfrastructureSandboxE2e>>;
};

export async function createNexusInfrastructureReleaseCandidateRuntime(
  repoRoot: string,
): Promise<NexusInfrastructureReleaseCandidateRuntime> {
  const governance = new NexusNetworkGovernanceRegistry();
  governance.registerQualifiedOperator({
    operatorRef: 'operator:relay-sim-us-east',
    relayRefs: Object.freeze(['relay-us-east-a']),
    governanceApprovalRef: 'gov:sim-approval-001',
    nowUtc: new Date().toISOString(),
  });
  governance.registerQualifiedOperator({
    operatorRef: 'operator:relay-sim-eu-central',
    relayRefs: Object.freeze(['relay-eu-central-a']),
    governanceApprovalRef: 'gov:sim-approval-002',
    nowUtc: new Date().toISOString(),
  });
  governance.registerQualifiedOperator({
    operatorRef: 'operator:relay-sim-ap-south',
    relayRefs: Object.freeze(['relay-ap-south-a']),
    governanceApprovalRef: 'gov:sim-approval-003',
    nowUtc: new Date().toISOString(),
  });

  return Object.freeze({
    governance,
    readinessReport: buildNexusInfrastructureReleaseCandidateReadinessReport(repoRoot),
    relayToolkitValidation: validateRelayOperatorConfiguration(repoRoot),
    e2e: await runNexusInfrastructureSandboxE2e(repoRoot),
  });
}