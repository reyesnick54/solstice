import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import { assertFrozenParametersUnchanged, parameterFingerprintFor } from './parameters.ts';
import type { ProductionRuleDecision, ProductionRuleProposal } from './types.ts';
import type { HeliosProductionRuleId } from './taxonomy.ts';

export function buildProductionRuleProposal(input: {
  readonly decision: ProductionRuleDecision;
  readonly notionalMinor: string;
  readonly currency: string;
  readonly capsuleVersion: string;
  readonly evidenceRefs: readonly string[];
  readonly now: UtcInstant;
}): ProductionRuleProposal {
  if (input.decision.action === 'NO_ACTION') {
    throw new Error('cannot build proposal for NO_ACTION');
  }
  const strategyId = input.decision.strategyId;
  const fingerprint = parameterFingerprintFor(strategyId);
  assertFrozenParametersUnchanged(strategyId, fingerprint);

  return Object.freeze({
    proposalId: `prp_${randomUUID()}`,
    strategyId,
    decision: input.decision,
    notionalMinor: input.notionalMinor,
    currency: input.currency,
    evidenceRefs: Object.freeze([...input.evidenceRefs]),
    capsuleVersion: input.capsuleVersion,
    parameterFingerprint: fingerprint,
    grantsOrderSubmission: false,
  });
}

export function proposalsFromDecisions(input: {
  readonly decisions: readonly ProductionRuleDecision[];
  readonly notionalByInstrument: Readonly<Record<string, string>>;
  readonly currency: string;
  readonly capsuleVersion: string;
  readonly evidenceRefs: readonly string[];
  readonly now: UtcInstant;
}): readonly ProductionRuleProposal[] {
  return Object.freeze(
    input.decisions
      .filter((d) => d.action !== 'NO_ACTION')
      .map((decision) =>
        buildProductionRuleProposal({
          decision,
          notionalMinor:
            input.notionalByInstrument[decision.instrumentId] ??
            input.notionalByInstrument.default ??
            '0',
          currency: input.currency,
          capsuleVersion: input.capsuleVersion,
          evidenceRefs: input.evidenceRefs,
          now: input.now,
        }),
      ),
  );
}

export function strategyIdFromProposal(proposal: ProductionRuleProposal): HeliosProductionRuleId {
  return proposal.strategyId;
}