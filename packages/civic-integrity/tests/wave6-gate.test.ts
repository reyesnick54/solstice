import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, isOk } from '@solstice/domain';

import { applyGateDecision } from '../src/gate/apply.ts';
import { evaluateVerificationGate } from '../src/gate/evaluate.ts';
import { claimId, createProposedClaim, type Claim } from '../src/status/status.ts';
import { applyTransition } from '../src/status/transitions.ts';
import { ONE, q } from '../src/verification/fixed.ts';
import { SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE } from '../src/verification/params.ts';
import type { RevealedBallot } from '../src/verification/types.ts';
import type { VerifierTrackRecord } from '../src/verification/gate-influence.ts';

const NOW = asUtcInstant('2026-01-01T00:00:00.000Z');

function ballot(nullifier: string, pseudonym: string, pNumerator: bigint, pDenom: bigint): RevealedBallot {
  return Object.freeze({
    nullifier,
    epochPseudonym: pseudonym,
    probabilityQ32: q(pNumerator, pDenom),
    revealState: 'REVEALED' as const,
  });
}

function trustedRecord(pseudonym: string): VerifierTrackRecord {
  return Object.freeze({
    epochPseudonym: pseudonym,
    resolvedBallots: 20n,
    brierSumQ32: q(1n, 10n) * 20n,
    trustedCoreEligible: true,
  });
}

function baseGateInput(
  overrides: Partial<Parameters<typeof evaluateVerificationGate>[0]> = {},
) {
  const id = claimId('claim.wave6.gate.001');
  const ballots = [
    ballot('n1', 'ver.alpha', 9n, 10n),
    ballot('n2', 'ver.beta', 9n, 10n),
    ballot('n3', 'ver.gamma', 9n, 10n),
  ];
  const trackRecords = Object.freeze({
    'ver.alpha': trustedRecord('ver.alpha'),
    'ver.beta': trustedRecord('ver.beta'),
    'ver.gamma': trustedRecord('ver.gamma'),
  });
  return Object.freeze({
    claimId: id,
    from: 'UNDER_VERIFICATION' as const,
    params: SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE,
    epochReference: 'epoch.2026.w01',
    source: Object.freeze({ sourceId: 'src.fixture', revisionDigest: 'rev-a', admitted: true }),
    subject: Object.freeze({ subjectKind: 'INSTITUTION', privacyBundleOk: true }),
    ballots,
    trackRecords,
    challenge: Object.freeze({ challengeWindowElapsed: true, pendingChallenge: false }),
    ...overrides,
  });
}

describe('Wave 6 PoBV gate (P6.8)', () => {
  it('corroborates when bridged vote clears theta and trusted core', () => {
    const evaluated = evaluateVerificationGate(baseGateInput());
    assert.equal(evaluated.ok, true);
    if (!evaluated.ok) {
      return;
    }
    assert.equal(evaluated.decision.to, 'CORROBORATED');
    for (const key of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'] as const) {
      assert.equal(evaluated.decision.conditions[key], true, key);
    }
  });

  it('opens abstain band without all-true gate conditions (C4 false)', () => {
    const ballots = [
      ballot('n1', 'ver.alpha', 1n, 2n),
      ballot('n2', 'ver.beta', 1n, 2n),
      ballot('n3', 'ver.gamma', 1n, 2n),
    ];
    const trackRecords = Object.freeze({
      'ver.alpha': Object.freeze({
        epochPseudonym: 'ver.alpha',
        resolvedBallots: 5n,
        brierSumQ32: q(1n, 10n) * 5n,
        trustedCoreEligible: false,
      }),
      'ver.beta': Object.freeze({
        epochPseudonym: 'ver.beta',
        resolvedBallots: 5n,
        brierSumQ32: q(1n, 10n) * 5n,
        trustedCoreEligible: false,
      }),
      'ver.gamma': Object.freeze({
        epochPseudonym: 'ver.gamma',
        resolvedBallots: 5n,
        brierSumQ32: q(1n, 10n) * 5n,
        trustedCoreEligible: false,
      }),
    });
    const evaluated = evaluateVerificationGate(baseGateInput({ ballots, trackRecords }));
    assert.equal(evaluated.ok, true);
    if (!evaluated.ok) {
      return;
    }
    assert.equal(evaluated.decision.to, 'OPEN');
    assert.equal(evaluated.decision.conditions.C4, false);
    assert.equal(
      (['C1', 'C2', 'C3', 'C5', 'C6'] as const).every((key) => evaluated.decision.conditions[key]),
      true,
    );
  });

  it('disputes when bridged vote is below reject threshold', () => {
    const ballots = [
      ballot('n1', 'ver.alpha', 1n, 10n),
      ballot('n2', 'ver.beta', 1n, 10n),
      ballot('n3', 'ver.gamma', 1n, 10n),
    ];
    const evaluated = evaluateVerificationGate(baseGateInput({ ballots }));
    assert.equal(evaluated.ok, true);
    if (!evaluated.ok) {
      return;
    }
    assert.equal(evaluated.decision.to, 'DISPUTED');
  });

  it('refuses while challenge window is open (C5)', () => {
    const evaluated = evaluateVerificationGate(
      baseGateInput({
        challenge: Object.freeze({ challengeWindowElapsed: false, pendingChallenge: false }),
      }),
    );
    assert.equal(evaluated.ok, false);
    if (evaluated.ok) {
      return;
    }
    assert.equal(evaluated.refusal.code, 'CHALLENGE_WINDOW_OPEN');
  });

  it('refuses with pending challenge until resolved', () => {
    const evaluated = evaluateVerificationGate(
      baseGateInput({
        challenge: Object.freeze({ challengeWindowElapsed: true, pendingChallenge: true }),
      }),
    );
    assert.equal(evaluated.ok, false);
    if (evaluated.ok) {
      return;
    }
    assert.equal(evaluated.refusal.code, 'CHALLENGE_PENDING');
  });

  it('re-runs gate from CHALLENGED after challenge resolved', () => {
    const proposed = createProposedClaim({
      claimId: claimId('claim.challenge.rerun'),
      recordedAt: NOW,
    }) as Claim & { readonly status: 'PROPOSED' };
    const toUnder = applyTransition(proposed, 'UNDER_VERIFICATION', NOW);
    assert.ok(isOk(toUnder));
    if (!isOk(toUnder)) {
      return;
    }
    let claim: Claim = toUnder.value;
    const first = evaluateVerificationGate(
      baseGateInput({ claimId: claim.claimId, from: 'UNDER_VERIFICATION' }),
    );
    assert.equal(first.ok, true);
    if (!first.ok) {
      return;
    }
    const underClaim = claim as Claim & { readonly status: 'UNDER_VERIFICATION' };
    const corroborated = applyGateDecision(underClaim, first.decision, NOW);
    assert.ok(isOk(corroborated));
    if (!isOk(corroborated)) {
      return;
    }
    const corroboratedClaim = corroborated.value as Claim & { readonly status: 'CORROBORATED' };
    claim = corroboratedClaim;
    const challenged = applyTransition(corroboratedClaim, 'CHALLENGED', NOW);
    assert.ok(isOk(challenged));
    if (!isOk(challenged)) {
      return;
    }
    const challengedClaim = challenged.value as Claim & { readonly status: 'CHALLENGED' };
    claim = challengedClaim;
    const second = evaluateVerificationGate(
      baseGateInput({
        claimId: claim.claimId,
        from: 'CHALLENGED',
        ballots: [
          ballot('n1', 'ver.alpha', 1n, 10n),
          ballot('n2', 'ver.beta', 1n, 10n),
          ballot('n3', 'ver.gamma', 1n, 10n),
        ],
      }),
    );
    assert.equal(second.ok, true);
    if (!second.ok) {
      return;
    }
    assert.equal(second.decision.from, 'CHALLENGED');
    assert.equal(second.decision.to, 'DISPUTED');
    const finalApply = applyGateDecision(challengedClaim, second.decision, NOW);
    assert.ok(isOk(finalApply));
    if (!isOk(finalApply)) {
      return;
    }
    const finalClaim = finalApply.value;
    assert.equal(finalClaim.status, 'DISPUTED');
  });

  it('refuses gate decision when subject kind violates C2', () => {
    assert.throws(() =>
      evaluateVerificationGate(
        baseGateInput({
          subject: Object.freeze({ subjectKind: 'PERSON', privacyBundleOk: true }),
        }),
      ),
    );
  });

  it('fixed-point helpers are deterministic', () => {
    assert.equal(q(1n, 4n), ONE / 4n);
    assert.equal(q(67n, 100n), (67n * ONE) / 100n);
  });
});