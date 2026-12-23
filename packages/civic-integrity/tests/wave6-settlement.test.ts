import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SKYREY_TESTNET_EMISSION_PARAMS_V3 } from '@solstice/civic-integrity';

import {
  buildSettledWork,
  deltaRQ32ForBallot,
  deltaRQ32ToMinor,
  settleClaimBallots,
  wiseEpochFromSettledWork,
  DELTA_R_Q32_TO_MINOR_RULE,
} from '../src/verification/settlement.ts';
import { resolveChallengeBond } from '../src/verification/bonds.ts';
import { ONE, q, qmul } from '../src/verification/fixed.ts';
import { rhoForLevel } from '../src/verification/levels.ts';
import type { RevealedBallot, VerifierTrackRecord } from '../src/verification/index.ts';
import { SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE } from '../src/verification/params.ts';

const record = (pseudonym: string): VerifierTrackRecord =>
  Object.freeze({
    epochPseudonym: pseudonym,
    resolvedBallots: 100n,
    brierSumQ32: q(1n, 10n) * 100n,
    trustedCoreEligible: true,
  });

describe('Wave 6 Brier settlement (P6.9)', () => {
  it('documents Q32.32 to minor conversion rule', () => {
    assert.match(DELTA_R_Q32_TO_MINOR_RULE, /2\^32/);
    assert.equal(deltaRQ32ToMinor(ONE), 1n);
    assert.equal(deltaRQ32ToMinor(ONE * 3n), 3n);
  });

  it('confident wrong loses exactly three times what confident right earns', () => {
    const rho = rhoForLevel('L2');
    const sEff = ONE;
    const right = deltaRQ32ForBallot({
      probabilityQ32: ONE,
      outcomeBit: 1,
      rhoQ32: rho,
      influenceQ32: sEff,
    });
    const wrong = deltaRQ32ForBallot({
      probabilityQ32: ONE,
      outcomeBit: 0,
      rhoQ32: rho,
      influenceQ32: sEff,
    });
    assert.equal(-wrong, 3n * right);
  });

  it('honest report maximizes expected deltaR on a grid (strictly proper)', () => {
    const rho = rhoForLevel('L1');
    const sEff = q(12n, 100n);
    const outcome: 0 | 1 = 1;
    const target = ONE;
    let best = -1n << 62n;
    let bestP = 0n;
    for (let i = 0; i <= 100; i += 1) {
      const p = q(BigInt(i), 100n);
      const delta = deltaRQ32ForBallot({
        probabilityQ32: p,
        outcomeBit: outcome,
        rhoQ32: rho,
        influenceQ32: sEff,
      });
      if (delta > best) {
        best = delta;
        bestP = p;
      }
    }
    assert.equal(bestP, target);
  });

  it('OPEN claims settle nothing', () => {
    const ballot: RevealedBallot = Object.freeze({
      nullifier: 'n1',
      epochPseudonym: 'ver.alpha',
      probabilityQ32: ONE,
      revealState: 'REVEALED',
    });
    const rows = settleClaimBallots({
      claimId: 'c.open',
      finalStatus: 'OPEN',
      ballots: [ballot],
      trackRecords: { 'ver.alpha': record('ver.alpha') },
      levels: { 'ver.alpha': 'L2' },
      params: SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE,
    });
    assert.equal(rows.length, 0);
  });

  it('contributions sum into WISE and split equals emission', () => {
    const claim = Object.freeze({
      claimId: 'c.1',
      verifiers: settleClaimBallots({
        claimId: 'c.1',
        finalStatus: 'CORROBORATED',
        ballots: [
          Object.freeze({
            nullifier: 'n1',
            epochPseudonym: 'ver.alpha',
            probabilityQ32: q(9n, 10n),
            revealState: 'REVEALED' as const,
          }),
          Object.freeze({
            nullifier: 'n2',
            epochPseudonym: 'ver.beta',
            probabilityQ32: q(8n, 10n),
            revealState: 'REVEALED' as const,
          }),
        ],
        trackRecords: {
          'ver.alpha': record('ver.alpha'),
          'ver.beta': record('ver.beta'),
        },
        levels: { 'ver.alpha': 'L2', 'ver.beta': 'L2' },
        params: SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE,
      }),
    });
    const settled = buildSettledWork({ epochId: 'epoch.test.1', claims: [claim] });
    const epoch = wiseEpochFromSettledWork(settled);
    const contribSum = epoch.contributions.reduce((s, row) => s + row.deltaRMinor, 0n);
    assert.equal(contribSum, epoch.computation.workUnitsMinor);
    const shareSum = epoch.computation.shares.reduce((s, row) => s + row.quantity, 0n);
    assert.equal(shareSum, epoch.computation.emissionMinor);
    assert.equal(epoch.parameterSetVersion, SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion);
  });

  it('challenge bond released on success and burned on failure', () => {
    const lock = Object.freeze({
      bondLockId: 'bond.1',
      challengerPseudonymRef: 'challenger.pseudo',
      bondMinor: 1_000_000n,
      assetId: 'SKYREY_COIN' as const,
      lockPurpose: 'ESCROW' as const,
    });
    assert.equal(resolveChallengeBond(lock, 'SUCCESS').action, 'RELEASE');
    assert.equal(resolveChallengeBond(lock, 'FAILURE').action, 'BURN');
  });
});