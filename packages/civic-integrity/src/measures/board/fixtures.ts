import { asUtcInstant } from '@solstice/domain';

import { ONE, q } from '../fixed-public.ts';
import { digestLensSpec, WAVE8_FIXTURE_LENS_LENIENT, WAVE8_FIXTURE_LENS_STRICT } from '../lens.ts';
import type { BoardDecisionLog } from './registry.ts';
import type { CipPolicyDomain } from './types.ts';

export const CIP_FIXTURE_POLICY_DOMAINS: readonly CipPolicyDomain[] = Object.freeze([
  Object.freeze({ domainId: 'cip.domain.public_finance.v1', label: 'Public finance' }),
  Object.freeze({ domainId: 'cip.domain.transparency.v1', label: 'Transparency' }),
  Object.freeze({ domainId: 'cip.domain.statistical_reporting.v1', label: 'Statistical reporting' }),
]);

export const CIP_FIXTURE_EPOCH_START = asUtcInstant('2026-01-01T00:00:00.000Z');

/** Testnet fixture weights (Q32): corroborated / source-attested / schema-valid / held. */
export function fixtureEvidenceWeightsDecision(board: BoardDecisionLog): void {
  const recorded = asUtcInstant('2026-01-01T00:00:00.000Z');
  const effective = asUtcInstant('2026-01-01T00:00:00.000Z');
  const result = board.append({
    decisionId: 'cip.board.fixture.evidence_weights.v1',
    kind: 'APPROVE_EVIDENCE_WEIGHTS',
    effectiveAt: effective,
    recordedAt: recorded,
    approvers: ['approver.alpha', 'approver.beta'],
    payload: Object.freeze({
      kind: 'APPROVE_EVIDENCE_WEIGHTS',
      weights: Object.freeze({
        CORROBORATED: ONE,
        SOURCE_ATTESTED: q(7n, 10n),
        SCHEMA_VALID: q(3n, 10n),
        HELD: 0n,
      }),
    }),
  });
  if ('code' in result) {
    throw new Error(result.message);
  }
}

export function fixturePublicationThresholdsDecision(board: BoardDecisionLog): void {
  const recorded = asUtcInstant('2026-01-01T00:00:00.000Z');
  const effective = asUtcInstant('2026-01-01T00:00:00.000Z');
  const result = board.append({
    decisionId: 'cip.board.fixture.publication_thresholds.v1',
    kind: 'SET_PUBLICATION_THRESHOLDS',
    effectiveAt: effective,
    recordedAt: recorded,
    approvers: ['approver.alpha', 'approver.beta'],
    payload: Object.freeze({
      kind: 'SET_PUBLICATION_THRESHOLDS',
      wMin: ONE,
      kappaMin: q(3n, 5n),
    }),
  });
  if ('code' in result) {
    throw new Error(result.message);
  }
}

export function fixtureDomainTaxonomyDecision(board: BoardDecisionLog): void {
  const recorded = asUtcInstant('2026-01-01T00:00:00.000Z');
  const effective = asUtcInstant('2026-01-01T00:00:00.000Z');
  const result = board.append({
    decisionId: 'cip.board.fixture.domain_taxonomy.v1',
    kind: 'APPROVE_DOMAIN_TAXONOMY',
    effectiveAt: effective,
    recordedAt: recorded,
    approvers: ['approver.alpha', 'approver.beta'],
    payload: Object.freeze({
      kind: 'APPROVE_DOMAIN_TAXONOMY',
      domains: CIP_FIXTURE_POLICY_DOMAINS,
    }),
  });
  if ('code' in result) {
    throw new Error(result.message);
  }
}

/** Approves two independent fixture lenses for every domain and sets the lenient lens as display default only. */
export function fixturePluralLensDecisions(board: BoardDecisionLog): void {
  const recorded = asUtcInstant('2026-01-01T00:00:00.000Z');
  const effective = asUtcInstant('2026-01-01T00:00:00.000Z');
  const approvers = ['cip.board.fixture.alpha', 'cip.board.fixture.beta'] as const;
  for (const spec of [WAVE8_FIXTURE_LENS_STRICT, WAVE8_FIXTURE_LENS_LENIENT]) {
    const result = board.append({
      decisionId: `cip.board.fixture.approve.${spec.lensVersion}`,
      kind: 'APPROVE_LENS_VERSION',
      effectiveAt: effective,
      recordedAt: recorded,
      approvers: [...approvers],
      payload: Object.freeze({
        kind: 'APPROVE_LENS_VERSION',
        lensId: spec.lensId,
        lensVersion: spec.lensVersion,
        parameterDigest: digestLensSpec(spec),
      }),
    });
    if ('code' in result) {
      throw new Error(result.message);
    }
  }
  const defaultResult = board.append({
    decisionId: 'cip.board.fixture.default_lens.lenient',
    kind: 'SET_DEFAULT_LENS',
    effectiveAt: effective,
    recordedAt: recorded,
    approvers: [...approvers],
    payload: Object.freeze({
      kind: 'SET_DEFAULT_LENS',
      lensId: WAVE8_FIXTURE_LENS_LENIENT.lensId,
      lensVersion: WAVE8_FIXTURE_LENS_LENIENT.lensVersion,
    }),
  });
  if ('code' in defaultResult) {
    throw new Error(defaultResult.message);
  }
}