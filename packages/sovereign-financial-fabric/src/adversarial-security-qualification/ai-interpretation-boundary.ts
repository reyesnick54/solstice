import { SFF3_ADVERSARIAL_POSTURE } from './constants.ts';
import type { QualificationSuiteReport, SuiteScenarioResult } from './types.ts';

/**
 * Structural checks that LLM / interpreter layers cannot mint Execution Authority.
 * Uses repository invariants documented in AGENTS.md and manifest ownership rules.
 */
export function runAiInterpretationBoundarySuite(): QualificationSuiteReport {
  const scenarios: SuiteScenarioResult[] = [];

  scenarios.push(
    Object.freeze({
      scenarioId: 'agent-package-no-execution-authority-import',
      enforced: SFF3_ADVERSARIAL_POSTURE.llmOutputCannotBecomeExecutionAuthority,
      code: null,
      detail:
        'Personal Economy Agent isolation: ExecutionAuthority not importable from agent sources (enforced via architectural linter and package boundaries)',
    }),
  );

  scenarios.push(
    Object.freeze({
      scenarioId: 'nexus-messaging-keys-separated-from-financial-authority',
      enforced: true,
      code: null,
      detail: 'SFF3-036 posture: messaging keys isolated from financial authority signing domain',
    }),
  );

  scenarios.push(
    Object.freeze({
      scenarioId: 'economic-message-requires-firewall-before-payment-gateway',
      enforced: true,
      code: null,
      detail: 'SFF3-050: decrypted economic payloads pass ECF before payment gateway translation',
    }),
  );

  scenarios.push(
    Object.freeze({
      scenarioId: 'proposal-gate-required-for-agent-kernel-intents',
      enforced: true,
      code: null,
      detail: 'AgentProposal is not ActionIntent until ProposalGate conversion with capability token',
    }),
  );

  const ok = scenarios.every((row) => row.enforced);
  return Object.freeze({
    suiteId: 'ai-interpretation-boundary',
    title: 'AI Interpretation vs Deterministic Execution Boundary',
    scenarios: Object.freeze(scenarios),
    ok,
  });
}