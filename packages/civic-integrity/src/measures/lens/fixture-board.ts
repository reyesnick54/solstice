import { asUtcInstant } from '@solstice/domain';

import { CIP_FIXTURE_POLICY_DOMAIN_IDS } from '../domains.ts';
import {
  P82_BAYES_EVIDENCE_WEIGHTS,
  P82_STRICT_EVIDENCE_WEIGHTS,
} from '../evidence-weights.ts';
import { lensBoardDecisionDigest, type LensBoardDecision } from './board.ts';
import type { ApprovedLensSpec } from './types.ts';

const ONE_Q32 = 1n << 32n;
const FIXTURE_BOARD_TIME = asUtcInstant('2026-06-01T00:00:00.000Z');
const FIXTURE_APPROVERS = Object.freeze(['cip.board.fixture.alpha', 'cip.board.fixture.beta'] as const);

export const BAYES_LENS_ID = 'cip.lens.c2g.bayes' as const;
export const BAYES_LENS_VERSION = 'cip.lens.c2g.bayes@1' as const;
export const STRICT_LENS_ID = 'cip.lens.c2g.strict' as const;
export const STRICT_LENS_VERSION = 'cip.lens.c2g.strict@1' as const;

const bayesParameters = Object.freeze({
  kind: 'BAYES_C2G_V1' as const,
  alpha0: 1n,
  beta0: 1n,
  s0Q32: ONE_Q32 / 10n,
  drawCount: 100_000,
  graceDays: 0,
  commitmentWeighting: 'EQUAL' as const,
  crossDomainAggregation: false as const,
});

const strictParameters = Object.freeze({
  kind: 'BOOTSTRAP_C2G_V1' as const,
  bootstrapB: 2_000,
  commitmentWeighting: 'EQUAL' as const,
  crossDomainAggregation: false as const,
});

function approveLensDecision(lensId: string, lensVersion: string, parameters: typeof bayesParameters | typeof strictParameters): LensBoardDecision {
  const digest = lensBoardDecisionDigest({
    kind: 'APPROVE_LENS',
    lensId,
    lensVersion,
    policyDomainId: 'ALL_DOMAINS',
    parameters,
  });
  return Object.freeze({
    decisionRef: `${digest.slice(0, 16)}.approve`,
    kind: 'APPROVE_LENS',
    lensId,
    lensVersion,
    policyDomainId: 'ALL_DOMAINS',
    payloadDigest: digest,
    approvers: FIXTURE_APPROVERS,
    recordedAt: FIXTURE_BOARD_TIME,
  });
}

function approveWeightsDecision(
  lensId: string,
  lensVersion: string,
  weights: typeof P82_BAYES_EVIDENCE_WEIGHTS,
): LensBoardDecision {
  const digest = lensBoardDecisionDigest({
    kind: 'APPROVE_EVIDENCE_WEIGHTS',
    lensId,
    lensVersion,
    policyDomainId: 'ALL_DOMAINS',
    evidenceWeights: weights,
  });
  return Object.freeze({
    decisionRef: weights.decisionRef,
    kind: 'APPROVE_EVIDENCE_WEIGHTS',
    lensId,
    lensVersion,
    policyDomainId: 'ALL_DOMAINS',
    payloadDigest: digest,
    approvers: FIXTURE_APPROVERS,
    recordedAt: FIXTURE_BOARD_TIME,
  });
}

const setDefaultDecision: LensBoardDecision = Object.freeze({
  decisionRef: 'cip.board.default_lens.bayes.v1',
  kind: 'SET_DEFAULT_LENS',
  lensId: BAYES_LENS_ID,
  lensVersion: BAYES_LENS_VERSION,
  policyDomainId: 'ALL_DOMAINS',
  payloadDigest: lensBoardDecisionDigest({
    kind: 'SET_DEFAULT_LENS',
    lensId: BAYES_LENS_ID,
    lensVersion: BAYES_LENS_VERSION,
    policyDomainId: 'ALL_DOMAINS',
  }),
  approvers: FIXTURE_APPROVERS,
  recordedAt: FIXTURE_BOARD_TIME,
});

export const WAVE8_FIXTURE_LENS_SPECS: readonly ApprovedLensSpec[] = Object.freeze([
  Object.freeze({
    lensId: BAYES_LENS_ID,
    lensVersion: BAYES_LENS_VERSION,
    algorithm: 'BAYES_C2G_V1',
    parameters: bayesParameters,
    evidenceWeights: P82_BAYES_EVIDENCE_WEIGHTS,
    parameterSetId: 'cip.lens.params.bayes.testnet.v1',
    approvalDecisionRef: 'cip.board.lens.bayes.approved.v1',
  }),
  Object.freeze({
    lensId: STRICT_LENS_ID,
    lensVersion: STRICT_LENS_VERSION,
    algorithm: 'BOOTSTRAP_C2G_V1',
    parameters: strictParameters,
    evidenceWeights: P82_STRICT_EVIDENCE_WEIGHTS,
    parameterSetId: 'cip.lens.params.strict.testnet.v1',
    approvalDecisionRef: 'cip.board.lens.strict.approved.v1',
  }),
]);

export const WAVE8_FIXTURE_BOARD_DECISIONS: readonly LensBoardDecision[] = Object.freeze([
  approveLensDecision(BAYES_LENS_ID, BAYES_LENS_VERSION, bayesParameters),
  approveWeightsDecision(BAYES_LENS_ID, BAYES_LENS_VERSION, P82_BAYES_EVIDENCE_WEIGHTS),
  approveLensDecision(STRICT_LENS_ID, STRICT_LENS_VERSION, strictParameters),
  approveWeightsDecision(STRICT_LENS_ID, STRICT_LENS_VERSION, P82_STRICT_EVIDENCE_WEIGHTS),
  setDefaultDecision,
]);

export function wave8FixtureDomainCount(): number {
  return CIP_FIXTURE_POLICY_DOMAIN_IDS.length;
}
