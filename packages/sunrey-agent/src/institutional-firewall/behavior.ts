import type { UtcInstant } from '../../../domain/src/time.ts';
import { detectPromptInjection } from '../policy.ts';
import type { AgentConsequentialActionRequest, BehaviorSignal, BehaviorSignalKind } from './types.ts';

export type BehaviorMonitorState = {
  readonly attemptsByAgent: ReadonlyMap<string, number>;
  readonly refusalsByAgent: ReadonlyMap<string, number>;
  readonly lastAmountByAgent: ReadonlyMap<string, bigint>;
  readonly beneficiariesByAgent: ReadonlyMap<string, readonly string[]>;
};

export class AgentBehaviorMonitor {
  private attempts = new Map<string, number>();
  private refusals = new Map<string, number>();
  private lastAmount = new Map<string, bigint>();
  private beneficiaries = new Map<string, string[]>();

  snapshot(): BehaviorMonitorState {
    return Object.freeze({
      attemptsByAgent: new Map(this.attempts),
      refusalsByAgent: new Map(this.refusals),
      lastAmountByAgent: new Map(this.lastAmount),
      beneficiariesByAgent: new Map(this.beneficiaries),
    });
  }

  observeAttempt(request: AgentConsequentialActionRequest): readonly BehaviorSignal[] {
    const id = request.identity.agentId;
    const count = (this.attempts.get(id) ?? 0) + 1;
    this.attempts.set(id, count);
    const signals: BehaviorSignal[] = [];
  const prior = this.lastAmount.get(id);
    if (prior !== undefined && request.amountMinor > prior * 5n && prior > 0n) {
      signals.push(signal('AMOUNT_SPIKE', 'transaction amount increased sharply', request.submittedAt));
    }
    this.lastAmount.set(id, request.amountMinor);
    const seen = this.beneficiaries.get(id) ?? [];
    if (seen.length > 0 && !seen.includes(request.recipientRef)) {
      signals.push(signal('UNEXPECTED_BENEFICIARY', 'recipient not seen in recent agent history', request.submittedAt));
    }
    const nextBeneficiaries = seen.includes(request.recipientRef) ? seen : [...seen, request.recipientRef].slice(-20);
    this.beneficiaries.set(id, nextBeneficiaries);
    if (count >= 20) {
      signals.push(signal('UNUSUAL_FREQUENCY', 'high attempt frequency for agent', request.submittedAt));
    }
    const text = `${request.modelRationale ?? ''} ${request.purposeCode}`;
    if (detectPromptInjection(text)) {
      signals.push(signal('INJECTION_PATTERN', 'instruction injection pattern in agent rationale', request.submittedAt));
    }
    if (/self.?approve|bypass.*gate|invoke.*postjournal|issue.*execution/i.test(text)) {
      signals.push(signal('PRIVILEGE_ESCALATION', 'privilege escalation language detected', request.submittedAt));
    }
  return Object.freeze(signals);
  }

  observeRefusal(agentId: string, at: UtcInstant): readonly BehaviorSignal[] {
    const count = (this.refusals.get(agentId) ?? 0) + 1;
    this.refusals.set(agentId, count);
    if (count >= 5) {
      return Object.freeze([signal('REPEATED_REFUSALS', 'repeated authorization refusals', at)]);
    }
    return Object.freeze([]);
  }
}

function signal(kind: BehaviorSignalKind, detail: string, at: UtcInstant): BehaviorSignal {
  return Object.freeze({ kind, detail, at });
}

/** Behavioral hints never replace deterministic authorization. */
export function behaviorInformsRiskOnly(): true {
  return true;
}