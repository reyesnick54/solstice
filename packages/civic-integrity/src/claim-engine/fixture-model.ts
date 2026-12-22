import type { Wave4SyntheticDocument } from '../sources/fixtures.ts';
import { WAVE5_FIXTURE_BINDING_VERSIONS, type ClaimEngineBindingVersions } from './bindings.ts';
import {
  buildAbstentionRecord,
  buildProposalRecord,
  buildRebuttalRecord,
  buildRejectionRecord,
  buildReviewDecisionRecord,
  buildStanceRecord,
  type ClaimEngineOutputRecord,
} from './records.ts';
import type { UtcInstant } from '@solstice/domain';

export type FixtureModelDecision =
  | Readonly<{ readonly kind: 'PROPOSE'; readonly contentHash: string; readonly structuredOutput: unknown }>
  | Readonly<{ readonly kind: 'ABSTAIN'; readonly reasonCode: string }>
  | Readonly<{ readonly kind: 'REJECT'; readonly reasonCode: string }>
  | Readonly<{ readonly kind: 'VALUE_STANCE'; readonly stanceDigest: string }>;

/** Deterministic fixture model outputs — no network, no live inference. */
export const WAVE5_FIXTURE_MODEL_OUTPUTS: Readonly<Record<string, FixtureModelDecision>> =
  Object.freeze({
    'alpina.gazette.en.v1': Object.freeze({
      kind: 'PROPOSE',
      contentHash: 'wave5-fixture-alpina-gazette-v1',
      structuredOutput: Object.freeze({
        claimClass: 'CONDUCT',
        spanRefs: Object.freeze([{ offset: '0', length: '128' }]),
      }),
    }),
    'alpina.gazette.en.v2': Object.freeze({
      kind: 'ABSTAIN',
      reasonCode: 'LOW_CONFIDENCE_REVISION_DELTA',
    }),
    'borealis.budget.en.v1': Object.freeze({
      kind: 'PROPOSE',
      contentHash: 'wave5-fixture-borealis-budget',
      structuredOutput: Object.freeze({
        claimClass: 'CONDUCT',
        spanRefs: Object.freeze([{ offset: '0', length: '256' }]),
      }),
    }),
    'coralense.stats.en.v1': Object.freeze({
      kind: 'REJECT',
      reasonCode: 'CALIBRATION_BELOW_THRESHOLD',
    }),
    'borealis.procurement.deleted': Object.freeze({
      kind: 'VALUE_STANCE',
      stanceDigest: 'wave5-stance-borealis-procurement-value',
    }),
  });

export function runFixtureModelOnDocument(input: {
  readonly doc: Wave4SyntheticDocument;
  readonly claimId: string;
  readonly recordedAt: UtcInstant;
  readonly binding?: ClaimEngineBindingVersions;
}): ClaimEngineOutputRecord {
  const binding = input.binding ?? WAVE5_FIXTURE_BINDING_VERSIONS;
  const decision =
    WAVE5_FIXTURE_MODEL_OUTPUTS[input.doc.key] ??
    Object.freeze({ kind: 'ABSTAIN', reasonCode: 'FIXTURE_NO_SCENARIO' } as const);
  const recordId = `cip.claim_engine.${input.doc.key}`;
  const subjectId = input.doc.subjectId;
  switch (decision.kind) {
    case 'PROPOSE':
      return buildProposalRecord({
        recordId,
        claimId: input.claimId,
        subjectId,
        contentHash: decision.contentHash,
        structuredOutput: decision.structuredOutput,
        binding,
        recordedAt: input.recordedAt,
      });
    case 'ABSTAIN':
      return buildAbstentionRecord({
        recordId,
        claimId: input.claimId,
        subjectId,
        reasonCode: decision.reasonCode,
        binding,
        recordedAt: input.recordedAt,
      });
    case 'REJECT':
      return buildRejectionRecord({
        recordId,
        claimId: input.claimId,
        subjectId,
        reasonCode: decision.reasonCode,
        binding,
        recordedAt: input.recordedAt,
      });
    case 'VALUE_STANCE':
      return buildStanceRecord({
        recordId,
        claimId: input.claimId,
        subjectId,
        stanceDigest: decision.stanceDigest,
        recordedAt: input.recordedAt,
      });
    default: {
      const _exhaustive: never = decision;
      throw new Error(`unhandled fixture decision ${JSON.stringify(_exhaustive)}`);
    }
  }
}

export function wave5FixtureReviewAndRebuttal(input: {
  readonly claimId: string;
  readonly subjectId: string;
  readonly recordedAt: UtcInstant;
}): readonly ClaimEngineOutputRecord[] {
  return Object.freeze([
    buildReviewDecisionRecord({
      recordId: 'cip.claim_engine.review.clerk-return.wave5',
      claimId: input.claimId,
      subjectId: input.subjectId,
      decisionCode: 'CLERK_RETURN',
      recordedAt: input.recordedAt,
    }),
    buildRebuttalRecord({
      recordId: 'cip.claim_engine.rebuttal.wave5-fixture',
      claimId: input.claimId,
      subjectId: input.subjectId,
      bodyDigest: 'wave5-rebuttal-body-digest-fixture',
      recordedAt: input.recordedAt,
    }),
  ]);
}