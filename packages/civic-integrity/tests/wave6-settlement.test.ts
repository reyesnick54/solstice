import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { resolveChallengeBond } from '../src/verification/bonds.ts';
import { ONE, q, qmul } from '../src/verification/fixed.ts';
import { levelChangesAtEpochBoundary, rhoForLevel, verifierLevelFor } from '../src/verification/levels.ts';
import {
  brierDeltaQ32,
  CIP_NON_REVEAL_PENALTY_Q32,
  deltaRQ32ToWorkMinor,
  DELTA_R_TO_WORK_MINOR_RULE,
  settleEpoch,
  wiseEmissionForEpoch,
  type SettlementBallot,
} from '../src/verification/settlement.ts';

const finalOutcome = (claimId: string, finalStatus: 'CORROBORATED' | 'DISPUTED' | 'OPEN' | 'NEEDS_EVIDENCE') =>
  Object.freeze({ claimId, finalStatus, challengeWindowClosed: true, pendingChallenge: false });

describe('P6.9 Brier settlement', () => {
  it('a confident wrong ballot loses exactly three times what a confident right one earns', () => {
    for (const rho of [rhoForLevel('L0'), rhoForLevel('L2'), rhoForLevel('L3')]) {
      const right = brierDeltaQ32({ rhoQ32: rho, sEffQ32: q(9n, 10n), pQ32: ONE, outcome: 1 });
      const wrong = brierDeltaQ32({ rhoQ32: rho, sEffQ32: q(9n, 10n), pQ32: ONE, outcome: 0 });
      assert.ok(right > 0n);
      assert.equal(-wrong, 3n * right);
    }
  });

  it('for any outcome probability, reporting it honestly maximises expected ΔR (grid property)', () => {
    const rho = rhoForLevel('L1');
    const sEff = q(1n, 1n);
    for (let truthPct = 0n; truthPct <= 100n; truthPct += 10n) {
      const truth = q(truthPct, 100n);
      let best = -(1n << 100n);
      let bestP = -1n;
      for (let pct = 0n; pct <= 100n; pct += 1n) {
        const p = q(pct, 100n);
        const expected =
          qmul(truth, brierDeltaQ32({ rhoQ32: rho, sEffQ32: sEff, pQ32: p, outcome: 1 })) +
          qmul(ONE - truth, brierDeltaQ32({ rhoQ32: rho, sEffQ32: sEff, pQ32: p, outcome: 0 }));
        if (expected > best) {
          best = expected;
          bestP = pct;
        }
      }
      assert.ok(bestP >= truthPct - 1n && bestP <= truthPct + 1n, `truth ${truthPct}% best report ${bestP}%`);
    }
  });

  it('documents the fixed ΔR to work-minor rule', () => {
    assert.match(DELTA_R_TO_WORK_MINOR_RULE, /10\^6/);
    assert.equal(deltaRQ32ToWorkMinor(ONE), 1_000_000n);
    assert.equal(deltaRQ32ToWorkMinor(-ONE), 0n);
  });

  const ballots: SettlementBallot[] = [
    { claimId: 'claim.c', epochPseudonym: 'psi.1', nullifier: 'n1', p: q(90n, 100n), revealState: 'REVEALED' },
    { claimId: 'claim.c', epochPseudonym: 'psi.2', nullifier: 'n2', p: q(20n, 100n), revealState: 'REVEALED' },
    { claimId: 'claim.c', epochPseudonym: 'psi.3', nullifier: 'n3', p: 0n, revealState: 'NON_REVEAL' },
    { claimId: 'claim.d', epochPseudonym: 'psi.1', nullifier: 'n4', p: q(10n, 100n), revealState: 'REVEALED' },
    { claimId: 'claim.open', epochPseudonym: 'psi.1', nullifier: 'n5', p: q(99n, 100n), revealState: 'REVEALED' },
  ];
  const weights = new Map([['psi.1', q(80n, 100n)], ['psi.2', q(80n, 100n)], ['psi.3', q(80n, 100n)]]);
  const levels = new Map([['psi.1', 'L2' as const], ['psi.2', 'L1' as const], ['psi.3', 'L2' as const]]);

  it('settles only final outcomes; OPEN and still-challengeable claims settle nothing; NON_REVEAL never earns', () => {
    const settlement = settleEpoch({
      epochId: 'e1',
      outcomes: [finalOutcome('claim.c', 'CORROBORATED'), finalOutcome('claim.d', 'DISPUTED'), finalOutcome('claim.open', 'OPEN')],
      ballots,
      cappedWeights: weights,
      levels,
    });
    assert.deepEqual(settlement.settledClaims.map((c) => c.claimId), ['claim.c', 'claim.d']);
    assert.ok(!settlement.contributions.some((c) => c.epochPseudonym === 'psi.3'), 'NON_REVEAL earns nothing');
    const pending = settleEpoch({
      epochId: 'e1',
      outcomes: [{ ...finalOutcome('claim.c', 'CORROBORATED'), pendingChallenge: true }],
      ballots,
      cappedWeights: weights,
      levels,
    });
    assert.equal(pending.contributions.length, 0, 'a pending challenge holds settlement');
    assert.ok(CIP_NON_REVEAL_PENALTY_Q32 > 0n);
  });

  it('contributions sum exactly to the WISE work total, and the split sums exactly to E_e', () => {
    const settlement = settleEpoch({
      epochId: 'e1',
      outcomes: [finalOutcome('claim.c', 'CORROBORATED'), finalOutcome('claim.d', 'DISPUTED')],
      ballots,
      cappedWeights: weights,
      levels,
    });
    const contributionTotal = settlement.contributions.reduce((a, c) => a + c.deltaRMinor, 0n);
    const workTotal = settlement.settledClaims.flatMap((c) => c.verifiers).reduce((a, v) => a + v.workMinor, 0n);
    assert.equal(contributionTotal, workTotal);
    const emission = wiseEmissionForEpoch(settlement, 1n);
    assert.equal(emission.workUnitsMinor, workTotal);
    const split = emission.shares.reduce((a, s) => a + s.quantity, 0n);
    assert.equal(split, emission.emissionMinor);
  });

  it('levels come from Wilson track records only and change at the boundary with an event', () => {
    assert.equal(verifierLevelFor({ correct: 0n, total: 0n }), 'L0');
    assert.equal(verifierLevelFor({ correct: 49n, total: 50n }), 'L2');
    assert.equal(verifierLevelFor({ correct: 190n, total: 200n }), 'L3');
    const changes = levelChangesAtEpochBoundary({
      previous: new Map([['rec.a', 'L1']]),
      counters: new Map([['rec.a', { correct: 49n, total: 50n }], ['rec.b', { correct: 0n, total: 0n }]]),
      changedAtUtc: asUtcInstant('2026-07-20T00:00:00.000Z'),
    });
    assert.equal(changes.events.length, 1);
    assert.equal(changes.events[0]!.toLevel, 'L2');
  });

  it('challenge bonds: success releases the escrow lock, failure is forfeited and never paid to verifiers', () => {
    const ok = resolveChallengeBond({ challengeId: 'ch1', bondLockId: 'lock1', bondAmountMinor: 1_000_000n, outcome: 'CHALLENGE_SUCCEEDED' });
    const lost = resolveChallengeBond({ challengeId: 'ch2', bondLockId: 'lock2', bondAmountMinor: 1_000_000n, outcome: 'CHALLENGE_FAILED' });
    assert.equal(ok.action, 'RELEASE_ESCROW_LOCK');
    assert.equal(lost.action, 'FORFEIT_PENDING_CHAIN_RULE');
    assert.notEqual(ok.resolutionDigest, lost.resolutionDigest);
  });
});
