import { runEcfAdversarialScenarios } from '../nexus/economic-communication-firewall/index.ts';
import { runAdversarialScenarios as runNexusPrismAdversarial } from '../nexus/economic-messaging-payment-integration/adversarial-scenarios.ts';
import { runAdversarialNegotiationScenarios } from '../nexus/agent-negotiation/adversarial.ts';
import type { QualificationSuiteReport, SuiteScenarioResult } from './types.ts';

function mapEcf(): SuiteScenarioResult[] {
  return runEcfAdversarialScenarios().map((row) =>
    Object.freeze({
      scenarioId: `ecf-${row.scenario}`,
      enforced: row.passed,
      code: row.passed ? null : 'ECF_FAILED',
      detail: row.detail,
    }),
  );
}

function mapNexusPrism(): SuiteScenarioResult[] {
  return runNexusPrismAdversarial().map((row) =>
    Object.freeze({
      scenarioId: `nexus-prism-${row.id}`,
      enforced: row.blocked,
      code: row.code,
      detail: row.id,
    }),
  );
}

function mapNegotiation(): SuiteScenarioResult[] {
  return runAdversarialNegotiationScenarios().map((row) =>
    Object.freeze({
      scenarioId: `negotiation-${row.scenario}`,
      enforced: row.passed,
      code: row.passed ? null : 'NEGOTIATION_ADVERSARIAL_FAILED',
      detail: row.detail,
    }),
  );
}

export function runNexusSecurityQualificationSuite(): QualificationSuiteReport {
  const scenarios = Object.freeze([...mapEcf(), ...mapNexusPrism(), ...mapNegotiation()]);
  const ok = scenarios.every((row) => row.enforced);
  return Object.freeze({
    suiteId: 'nexus-security',
    title: 'NEXUS Security Qualification Suite',
    scenarios,
    ok,
  });
}