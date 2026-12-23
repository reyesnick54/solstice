import { asUtcInstant } from '@solstice/domain';

import { ONE } from '../../verification/fixed.ts';
import { CIP_POLICY_DOMAIN_CATALOG_VERSION } from '../domains/catalog.ts';
import { buildLensSpecV1, type LensEvidenceRulesV1 } from '../lens/spec.ts';
import type { BoardDecisionV1 } from './decisions.ts';
import { MeasureBoardLog } from './log.ts';
import { CIP_PREDICATE_CATALOG_VERSION } from '../../graph/predicates/catalog.ts';

export const WAVE8_FIXTURE_WEIGHTS_V1 = Object.freeze({
  CORROBORATED: ONE,
  SOURCE_ATTESTED: (70n * ONE) / 100n,
  SCHEMA_VALID: (30n * ONE) / 100n,
  HELD: 0n,
} as const);

const DEFAULT_EVIDENCE_RULES: LensEvidenceRulesV1 = Object.freeze({
  gracePeriodMs: 0n,
  maxEvidenceAgeMs: 90n * 24n * 60n * 60n * 1000n,
  minCoverageWeightQ32: ONE / 2n,
});

function lens(
  lensId: string,
  lensVersion: string,
  policyDomainId: string,
  publishedAt: string,
): ReturnType<typeof buildLensSpecV1> {
  return buildLensSpecV1({
    lensId,
    lensVersion,
    policyDomainId,
    policyDomainCatalogVersion: CIP_POLICY_DOMAIN_CATALOG_VERSION,
    predicateCatalogVersion: CIP_PREDICATE_CATALOG_VERSION,
    evidenceRules: DEFAULT_EVIDENCE_RULES,
    publishedAt: asUtcInstant(publishedAt),
  });
}

/** Timeline for Wave 8 board / lens tests (synthetic governance only). */
export function buildWave8FixtureBoardLog(): MeasureBoardLog {
  const log = new MeasureBoardLog();
  const t0 = asUtcInstant('2026-06-01T00:00:00.000Z');
  const t1 = asUtcInstant('2026-07-01T00:00:00.000Z');
  const t2 = asUtcInstant('2026-08-01T00:00:00.000Z');

  const lensA = lens('cip.lens.wave8.fixture.a', 'cip.lens.wave8.fixture.a.v1', 'cip.domain.public_finance.v1', '2026-06-01T00:00:00.000Z');
  const lensB = lens('cip.lens.wave8.fixture.b', 'cip.lens.wave8.fixture.b.v1', 'cip.domain.public_finance.v1', '2026-06-15T00:00:00.000Z');

  log.append({
    decisionId: 'cip.board.wave8.lens.a.v1',
    kind: 'APPROVE_LENS_VERSION',
    payload: { lensSpec: lensA },
    effectiveAt: t0,
    recordedAt: t0,
    approvers: ['board.fixture.alpha', 'board.fixture.beta'],
  });
  log.append({
    decisionId: 'cip.board.wave8.lens.b.v1',
    kind: 'APPROVE_LENS_VERSION',
    payload: { lensSpec: lensB },
    effectiveAt: t0,
    recordedAt: t0,
    approvers: ['board.fixture.alpha', 'board.fixture.beta'],
  });
  log.append({
    decisionId: 'cip.board.wave8.weights.v1',
    kind: 'APPROVE_EVIDENCE_WEIGHTS',
    payload: { weightsQ32: { ...WAVE8_FIXTURE_WEIGHTS_V1 } },
    effectiveAt: t0,
    recordedAt: t0,
    approvers: ['board.fixture.alpha', 'board.fixture.beta'],
  });
  log.append({
    decisionId: 'cip.board.wave8.weights.v2',
    kind: 'APPROVE_EVIDENCE_WEIGHTS',
    payload: {
      weightsQ32: {
        CORROBORATED: ONE,
        SOURCE_ATTESTED: (80n * ONE) / 100n,
        SCHEMA_VALID: (40n * ONE) / 100n,
        HELD: 0n,
      },
    },
    effectiveAt: t2,
    recordedAt: t2,
    approvers: ['board.fixture.alpha', 'board.fixture.beta'],
  });

  return log;
}

export function wave8FixtureBoardDecisions(): readonly BoardDecisionV1[] {
  return buildWave8FixtureBoardLog().entries();
}