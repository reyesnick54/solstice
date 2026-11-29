import { runEmpSimulationScenarios } from '../economic-message-protocol/scenarios.ts';
import { buildNexusRelayFabricQualificationReport } from '../relay-fabric/qualification.ts';
import { NEXUS_MESSAGING_TEST_VECTORS } from '../messaging/test-vectors.ts';
import { PEI_GOLDEN_VECTOR } from '../proof-of-economic-intent/vectors.ts';
import { negotiateNexusProtocolVersion } from './protocol-version-governance.ts';

export type NexusConformanceSuiteResult = {
  readonly schemaVersion: 'sunrey.nexus.conformance.v1';
  readonly ok: boolean;
  readonly empScenarios: { readonly passed: number; readonly failed: number };
  readonly relayQualification: boolean;
  readonly protocolNegotiationRejectsDowngrade: boolean;
  readonly securityVectorRefs: readonly string[];
};

export function runNexusProtocolConformanceSuite(repoRoot: string): NexusConformanceSuiteResult {
  const empResults = runEmpSimulationScenarios();
  const empFailed = empResults.filter((r) => !r.passed).length;
  const relay = buildNexusRelayFabricQualificationReport(repoRoot);
  const downgrade = negotiateNexusProtocolVersion({
    clientMessagingVersion: 'sunrey.nexus.messaging.preview.v0',
    clientEmpVersion: 'sunrey.sff3.emp.v1',
    clientRelayVersion: 'nexus-relay/1.0.0',
  });

  return Object.freeze({
    schemaVersion: 'sunrey.nexus.conformance.v1',
    ok: empFailed === 0 && relay.multiRelaySandbox && downgrade.outcome === 'REFUSE' && downgrade.code === 'DEPRECATED',
    empScenarios: Object.freeze({ passed: empResults.length - empFailed, failed: empFailed }),
    relayQualification: relay.multiRelaySandbox,
    protocolNegotiationRejectsDowngrade: downgrade.outcome === 'REFUSE',
    securityVectorRefs: Object.freeze([
      NEXUS_MESSAGING_TEST_VECTORS.protocolVersion,
      PEI_GOLDEN_VECTOR.domainId,
      'packages/sovereign-financial-fabric/src/nexus/messaging/test-vectors.ts',
      'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent/vectors.ts',
    ]),
  });
}