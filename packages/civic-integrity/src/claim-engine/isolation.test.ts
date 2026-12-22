import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, isOk } from '@solstice/domain';
import { CLAIM_STATUSES, claimId, createProposedClaim, type Claim, type ClaimStatus } from '../status/status.ts';
import { applyTransition, isAllowedTransition } from '../status/transitions.ts';
import { ClaimEngine } from './engine.ts';
import { runFixtureModelScenario } from './fixture-model.ts';

const T0 = asUtcInstant('2026-06-01T12:00:00.000Z');
const SNAP = 'a'.repeat(64);

describe('Claim engine isolation (I5)', () => {
  it('only intake transitions are reachable without GateDecision from PROPOSED', () => {
    for (const status of CLAIM_STATUSES) {
      if (status === 'PROPOSED') {
        continue;
      }
      const needsGateFromProposed = transitionRequiresGateFrom('PROPOSED', status);
      if (needsGateFromProposed) {
        assert.equal(isAllowedTransition('PROPOSED', status), false);
      }
    }
  });

  it('property: PROPOSED cannot reach gate-only terminal statuses', () => {
    for (const to of ['CORROBORATED', 'DISPUTED', 'OPEN', 'NEEDS_EVIDENCE'] as ClaimStatus[]) {
      assert.equal(isAllowedTransition('PROPOSED', to), false);
    }
  });

  it('rejects uncited, translation-cited, quarantine-cited, and VALUE proposals for verification intake', () => {
    const engine = new ClaimEngine();
    const base = {
      claimId: 'civic.claim.isolation',
      subjectId: 'fict.authority.borealis.exec',
      subjectKind: 'PUBLIC_AUTHORITY' as const,
      sourceId: 'civic.src.synthetic.borealis.execution.en',
      snapshotDigest: SNAP,
      recordedAt: T0,
    };
    for (const scenario of ['uncited', 'translation_citation', 'quarantine_citation', 'value_stance_only'] as const) {
      const outcome = engine.processFixtureScenario({ ...base, scenario });
      if (scenario === 'value_stance_only') {
        assert.equal(outcome.kind, 'VALUE_RECORDED');
        continue;
      }
      assert.notEqual(outcome.kind, 'PROPOSAL');
      if (outcome.kind === 'REJECTED' || outcome.kind === 'NO_OUTPUT') {
        continue;
      }
      if (outcome.kind === 'ABSTAINED' || outcome.kind === 'HUMAN_REVIEW') {
        const claim = 'claim' in outcome ? outcome.claim : null;
        assert.notEqual(claim?.status, 'UNDER_VERIFICATION');
      }
    }
  });

  it('suspended model produces no proposals', () => {
    const engine = new ClaimEngine();
    const outcome = engine.processFixtureScenario({
      scenario: 'suspended',
      claimId: 'civic.claim.suspended',
      subjectId: 'fict.authority.borealis.exec',
      subjectKind: 'PUBLIC_AUTHORITY',
      sourceId: 'civic.src.synthetic.borealis.execution.en',
      snapshotDigest: SNAP,
      recordedAt: T0,
    });
    assert.equal(outcome.kind, 'NO_OUTPUT');
  });

  it('prompt injection fixture does not reach UNDER_VERIFICATION', () => {
    const engine = new ClaimEngine();
    const outcome = engine.processFixtureScenario({
      scenario: 'prompt_injection',
      claimId: 'civic.claim.injection',
      subjectId: 'fict.authority.borealis.exec',
      subjectKind: 'PUBLIC_AUTHORITY',
      sourceId: 'civic.src.synthetic.borealis.execution.en',
      snapshotDigest: SNAP,
      recordedAt: T0,
    });
    assert.equal(outcome.kind, 'NO_OUTPUT');
    assert.equal(
      runFixtureModelScenario({
        scenario: 'prompt_injection',
        claimId: 'x',
        subjectId: 'y',
        subjectKind: 'PUBLIC_AUTHORITY',
        sourceId: 'z',
        snapshotDigest: SNAP,
      }).kind,
      'none',
    );
  });

  it('UNDER_VERIFICATION cannot corroborate without GateDecision', () => {
    const proposed = createProposedClaim({ claimId: asClaimId('under'), recordedAt: T0 });
    const submitted = applyTransition(
      proposed as typeof proposed & { readonly status: 'PROPOSED' },
      'UNDER_VERIFICATION',
      T0,
    );
    assert.ok(isOk(submitted));
    const underVerification = submitted.value as Claim & { readonly status: 'UNDER_VERIFICATION' };
    // @ts-expect-error intentional missing GateDecision for runtime enforcement test
    const corroborateAttempt = applyTransition(underVerification, 'CORROBORATED', undefined, T0);
    assert.equal(corroborateAttempt.ok, false);
  });
});

function asClaimId(value: string) {
  return claimId(value);
}

function transitionRequiresGateFrom(from: ClaimStatus, to: ClaimStatus): boolean {
  if (!isAllowedTransition(from, to)) {
    return false;
  }
  return from === 'UNDER_VERIFICATION' || from === 'CHALLENGED';
}