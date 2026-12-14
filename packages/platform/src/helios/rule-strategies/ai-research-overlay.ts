import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import type { ProductionRuleProposal } from '@solstice/strategy-lab';
import { PR_AI_OVERLAY_PARAMS } from '@solstice/strategy-lab';

import type { OverlayFlagKind } from './taxonomy.ts';

export type OverlayScreeningInput = {
  readonly proposal: ProductionRuleProposal;
  readonly newsRefs: readonly string[];
  readonly filingRefs: readonly string[];
  readonly screeningModelId: string;
  readonly now: UtcInstant;
};

export type OverlayScreeningFlag = {
  readonly flagId: string;
  readonly kind: OverlayFlagKind;
  readonly evidenceRefs: readonly string[];
  readonly rationale: string;
  readonly recordedAt: UtcInstant;
  readonly screeningModelId: string;
};

/**
 * H1.4 screening model port (deterministic fixture — no live network).
 * Reviews proposal context and emits VETO_CANDIDATE or SUPPORT with evidence refs.
 */
export function runAiResearchOverlayScreening(input: OverlayScreeningInput): OverlayScreeningFlag {
  const params = PR_AI_OVERLAY_PARAMS;
  if (input.screeningModelId !== params.screeningModelId) {
    return Object.freeze({
      flagId: `ovf_${randomUUID()}`,
      kind: 'VETO_CANDIDATE',
      evidenceRefs: Object.freeze(['screening:model_mismatch']),
      rationale: 'Unknown screening model — fail closed to veto candidate',
      recordedAt: input.now,
      screeningModelId: input.screeningModelId,
    });
  }

  const adverse = input.filingRefs.some((ref) => ref.includes('material_weakness') || ref.includes('litigation'));
  const supportive = input.newsRefs.some((ref) => ref.includes('upgrade') || ref.includes('contract_win'));

  if (adverse) {
    return Object.freeze({
      flagId: `ovf_${randomUUID()}`,
      kind: 'VETO_CANDIDATE',
      evidenceRefs: Object.freeze([...input.filingRefs, ...input.newsRefs].slice(0, 5)),
      rationale: 'Adverse filing signal from H1.4 screening',
      recordedAt: input.now,
      screeningModelId: params.screeningModelId,
    });
  }

  return Object.freeze({
    flagId: `ovf_${randomUUID()}`,
    kind: 'SUPPORT',
    evidenceRefs: Object.freeze(supportive ? [...input.newsRefs].slice(0, 3) : []),
    rationale: supportive ? 'Supportive news context' : 'Neutral screening — no veto',
    recordedAt: input.now,
    screeningModelId: params.screeningModelId,
  });
}

export type OverlayAdjustedProposal = {
  readonly proposal: ProductionRuleProposal;
  readonly flag: OverlayScreeningFlag;
  readonly adjustedNotionalMinor: string;
  readonly blocked: boolean;
};

/**
 * Deterministic overlay application — VETO_CANDIDATE may shrink or block; never enlarges.
 */
export function applyOverlayToProposal(input: {
  readonly proposal: ProductionRuleProposal;
  readonly flag: OverlayScreeningFlag;
}): OverlayAdjustedProposal {
  const original = BigInt(input.proposal.notionalMinor);
  const params = PR_AI_OVERLAY_PARAMS;

  if (input.flag.kind === 'SUPPORT' || params.supportBoostForbidden) {
    return Object.freeze({
      proposal: input.proposal,
      flag: input.flag,
      adjustedNotionalMinor: input.proposal.notionalMinor,
      blocked: false,
    });
  }

  const shrunk = (original * BigInt(params.vetoShrinkFactorBps)) / 10_000n;
  if (shrunk <= 0n) {
    return Object.freeze({
      proposal: Object.freeze({
        ...input.proposal,
        notionalMinor: '0',
      }),
      flag: input.flag,
      adjustedNotionalMinor: '0',
      blocked: true,
    });
  }

  if (shrunk > original) {
    throw new Error('overlay must not enlarge proposal notional');
  }

  return Object.freeze({
    proposal: Object.freeze({
      ...input.proposal,
      notionalMinor: shrunk.toString(),
    }),
    flag: input.flag,
    adjustedNotionalMinor: shrunk.toString(),
    blocked: false,
  });
}