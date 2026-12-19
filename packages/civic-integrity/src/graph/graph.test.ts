import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';
import type { CegClaimNode, CegSubjectNode } from './nodes.ts';
import { createCegNodeStore, supersedeCegNode } from './nodes.ts';
import {
  validateCegNode,
  validateCegNodeDeterministic,
  validationResultSignature,
} from './validate.ts';

const T0 = asUtcInstant('2026-01-01T00:00:00Z');
const T1 = asUtcInstant('2026-01-02T00:00:00Z');
const T2 = asUtcInstant('2026-01-03T00:00:00Z');

function baseSubject(overrides: Partial<CegSubjectNode> = {}): CegSubjectNode {
  return Object.freeze({
    nodeId: 'subject-1',
    kind: 'SUBJECT',
    subjectType: 'INSTITUTION',
    institutionRef: 'institution:gb-parliament',
    displayLabel: 'UK Parliament',
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
    ...overrides,
  });
}

function baseClaim(overrides: Partial<CegClaimNode> = {}): CegClaimNode {
  return Object.freeze({
    nodeId: 'claim-1',
    kind: 'CLAIM',
    claimRef: 'claim:session-attendance-2026-q1',
    statement: 'Plenary session minutes were published within the statutory window.',
    evidenceRefs: Object.freeze(['evidence-1']),
    legalReviewState: 'RESEARCH_REQUIRED',
    validTime: T0,
    knowableAt: T0,
    recordedAt: T1,
    version: 0n,
    ...overrides,
  });
}

describe('Civic Evidence Graph validators', () => {
  it('rejects a natural-person subject type and person-identifying fields', () => {
    const byType = validateCegNode(
      baseSubject({
        nodeId: 'subject-person-type',
        subjectType: 'PERSON' as CegSubjectNode['subjectType'],
      }),
    );
    assert.equal(byType.ok, false);
    if (byType.ok) throw new Error('expected failure');
    assert.equal(
      byType.issues.some((issue) => issue.code === 'INVALID_SUBJECT_TYPE'),
      true,
    );

    const byField = validateCegNode(
      baseSubject({
        nodeId: 'subject-person-field',
        institutionRef: 'should-not-have-person-id',
        ...({ personId: 'person-123' } as unknown as Partial<CegSubjectNode>),
      }),
    );
    assert.equal(byField.ok, false);
    if (byField.ok) throw new Error('expected failure');
    assert.equal(
      byField.issues.some((issue) => issue.code === 'NATURAL_PERSON_SUBJECT_FIELD'),
      true,
    );
  });

  it('rejects forbidden political data fields on claims', () => {
    const result = validateCegNode(
      baseClaim({
        ...({ vote: 'yes' } as unknown as Partial<CegClaimNode>),
      }),
    );
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected failure');
    assert.deepEqual(
      result.issues.map((issue) => issue.code),
      ['POLITICAL_DATA_FIELD'],
    );
  });

  it('rejects a claim without evidence references', () => {
    const result = validateCegNode(baseClaim({ evidenceRefs: Object.freeze([]) }));
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected failure');
    assert.deepEqual(
      result.issues.map((issue) => issue.code),
      ['CLAIM_WITHOUT_EVIDENCE'],
    );
  });

  it('rejects recorded_at earlier than knowable_at', () => {
    const result = validateCegNode(
      baseClaim({
        knowableAt: T2,
        recordedAt: T0,
      }),
    );
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected failure');
    assert.equal(
      result.issues.some((issue) => issue.code === 'RECORDED_BEFORE_KNOWABLE'),
      true,
    );
  });

  it('supersedes a node revision while preserving the prior version in the store', () => {
    const prior = baseSubject({ nodeId: 'subject-rev-1', version: 2n, displayLabel: 'Label v2' });
    const empty = createCegNodeStore();
    const successorDraft: CegSubjectNode = baseSubject({
      nodeId: 'subject-rev-2',
      displayLabel: 'Label v3',
    });
    const { store, successor } = supersedeCegNode(empty, prior, successorDraft);

    assert.equal(successor.version, 3n);
    assert.equal(successor.supersedes, 'subject-rev-1');
    const preservedPrior = store.nodes.get('subject-rev-1');
    assert.equal(preservedPrior?.kind, 'SUBJECT');
    if (preservedPrior?.kind === 'SUBJECT') {
      assert.equal(preservedPrior.displayLabel, 'Label v2');
    }
    const storedSuccessor = store.nodes.get('subject-rev-2');
    assert.equal(storedSuccessor?.kind, 'SUBJECT');
    if (storedSuccessor?.kind === 'SUBJECT') {
      assert.equal(storedSuccessor.displayLabel, 'Label v3');
    }
    assert.equal(validateCegNode(successor).ok, true);
  });

  it('property test: validation output is deterministic for varied nodes', () => {
    const seeds = [
      baseSubject(),
      baseSubject({ subjectType: 'JURISDICTION', institutionRef: 'jurisdiction:eu' }),
      baseClaim(),
      baseClaim({ evidenceRefs: Object.freeze([]) }),
      baseClaim({ ...({ vote: 'yes' } as unknown as Partial<CegClaimNode>) }),
    ];

    for (let iteration = 0; iteration < 200; iteration++) {
      const node = seeds[iteration % seeds.length];
      if (!node) continue;
      const once = validateCegNode(node);
      const twice = validateCegNodeDeterministic(node);
      assert.equal(validationResultSignature(once), validationResultSignature(twice));
      if (once.ok) {
        assert.equal(twice.ok, true);
      } else {
        assert.equal(twice.ok, false);
        assert.deepEqual(twice.issues, once.issues);
      }
    }
  });
});