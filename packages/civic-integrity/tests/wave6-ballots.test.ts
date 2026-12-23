import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { buildAssignments, type AssignableClaim } from '../src/verification/assignment.ts';
import { q } from '../src/verification/fixed.ts';
import {
  BALLOT_RATINGS,
  ballotAnchorRoot,
  ballotCommitmentDigestFromPlaintext,
  ballotCommitmentSubmission,
  ballotRevealRoot,
  commitBallot,
  InMemoryBallotStore,
  markNonReveal,
  preRevealTallySurface,
  revealBallot,
} from '../src/verification/ballots.ts';
import {
  VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE,
  claimNullifier,
  epochPseudonym,
  verifierPseudonymFromSecret,
} from '../src/verification/identity.ts';

const SECRET = new Uint8Array(32).fill(0x55);
const pseudonym = verifierPseudonymFromSecret(SECRET);
const psiE = epochPseudonym(pseudonym, '2026-W20');
const epoch = '2026-W20';
const beacon = '11'.repeat(32);

const window = Object.freeze({
  commitStartUtc: '2026-05-01T00:00:00.000Z',
  commitEndUtc: '2026-05-03T00:00:00.000Z',
  revealStartUtc: '2026-05-03T00:00:00.000Z',
  revealEndUtc: '2026-05-05T00:00:00.000Z',
});

const claims: AssignableClaim[] = [
  Object.freeze({ claimId: 'claim.ballot', claimKind: 'FACT', subjectId: 'subject', languages: ['en'] }),
];

const assignment = buildAssignments({
  epoch,
  beaconDigest: beacon,
  k: 1,
  claims,
  registry: [
    Object.freeze({
      sequence: 0,
      epochId: epoch,
      epochPseudonym: psiE,
      credentialIssuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE,
      recordPseudonym: 'rp.' + psiE,
      issuerId: 'issuer',
      tier: 'BASIC',
      credentialDigest: 'cc'.repeat(32),
      subjectConflictIds: Object.freeze([]),
      languages: Object.freeze(['en']),
      registeredAtUtc: asUtcInstant('2026-05-01T00:00:00.000Z'),
      registrationDigest: 'aa'.repeat(32),
    }),
  ],
});

function ballot(salt: string) {
  const claimId = 'claim.ballot';
  return Object.freeze({
    claimId,
    epoch,
    epochPseudonym: psiE,
    nullifier: claimNullifier(psiE, claimId, epoch),
    rating: BALLOT_RATINGS.HELPFUL,
    p: q(50n, 100n),
    salt,
  });
}

describe('P6.3 commit–reveal ballots', () => {
  it('rejects duplicate nullifiers, bad windows, and unassigned verifiers', async () => {
    const store = new InMemoryBallotStore();
    const committed = await commitBallot({
      submission: ballotCommitmentSubmission(ballot('salt-a')),
      nowUtc: '2026-05-02T00:00:00.000Z',
      window,
      assignment,
      store,
    });
    await assert.rejects(() =>
      commitBallot({
        submission: ballotCommitmentSubmission(ballot('salt-a')),
        nowUtc: '2026-05-02T00:00:00.000Z',
        window,
        assignment,
        store,
      }),
    );
    await assert.rejects(() =>
      commitBallot({
        submission: ballotCommitmentSubmission(ballot('late')),
        nowUtc: '2026-05-04T00:00:00.000Z',
        window,
        assignment,
        store,
      }),
    );
    const otherPsi = epochPseudonym(pseudonym, '2026-W21');
    await assert.rejects(() =>
      commitBallot({
        submission: ballotCommitmentSubmission({ ...ballot('x'), epochPseudonym: otherPsi, nullifier: claimNullifier(otherPsi, 'claim.ballot', epoch) }),
        nowUtc: '2026-05-02T00:00:00.000Z',
        window,
        assignment,
        store,
      }),
    );
    const surface = preRevealTallySurface(epoch, await store.listCommitments(epoch));
    assert.equal(surface.commitmentCount, 1);
    assert.equal('rating' in surface, false);
    assert.equal(ballotAnchorRoot([committed]), ballotAnchorRoot(await store.listCommitments(epoch)));
  });

  it('reveals only matching plaintext and records NON_REVEAL', async () => {
    const store = new InMemoryBallotStore();
    const plain = ballot('reveal-salt');
    await commitBallot({ submission: ballotCommitmentSubmission(plain), nowUtc: '2026-05-02T00:00:00.000Z', window, assignment, store });
    await assert.rejects(() =>
      revealBallot({
        ballot: { ...plain, rating: BALLOT_RATINGS.UNHELPFUL },
        nowUtc: '2026-05-04T00:00:00.000Z',
        window,
        store,
      }),
    );
    await assert.rejects(() =>
      revealBallot({ ballot: plain, nowUtc: '2026-05-02T00:00:00.000Z', window, store }),
    );
    const revealed = await revealBallot({
      ballot: plain,
      nowUtc: '2026-05-04T00:00:00.000Z',
      window,
      store,
    });
    assert.equal(revealed.outcome, 'REVEALED');
    const stored = (await store.listCommitments(epoch))[0]!;
    const nonReveal = markNonReveal({ stored, nowUtc: '2026-05-05T00:00:00.000Z' });
    assert.equal(nonReveal.outcome, 'NON_REVEAL');
    assert.equal(ballotCommitmentDigestFromPlaintext(plain), stored.commitmentDigest);
    assert.equal(ballotRevealRoot([revealed, nonReveal]), ballotRevealRoot([nonReveal, revealed]));
  });

  it('commit carries no rating, probability or salt, and a forged nullifier cannot add a second ballot', async () => {
    const store = new InMemoryBallotStore();
    const submission = ballotCommitmentSubmission(ballot('secret-salt'));
    for (const field of ['rating', 'p', 'salt']) {
      assert.equal(field in submission, false, `${field} must not be sent at commit time`);
    }
    await commitBallot({ submission, nowUtc: '2026-05-02T00:00:00.000Z', window, assignment, store });
    const second = ballotCommitmentSubmission({ ...ballot('other-salt'), nullifier: 'ff'.repeat(32) });
    await assert.rejects(
      () => commitBallot({ submission: second, nowUtc: '2026-05-02T00:00:00.000Z', window, assignment, store }),
      /nullifier does not match/,
    );
    assert.equal((await store.listCommitments(epoch)).length, 1);
  });
});