import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ONE, q } from '../src/verification/fixed.ts';
import {
  BALLOT_RATINGS,
  ballotAnchorRoot,
  ballotCommitmentDigestFromPlaintext,
  commitBallot,
  InMemoryBallotStore,
  markNonReveal,
  preRevealTallySurface,
  revealBallot,
} from '../src/verification/ballots.ts';
import { buildAssignments, type AssignableClaim } from '../src/verification/assignment.ts';
import { deriveEpochPseudonym, deriveNullifier, deriveVerifierPseudonym } from '../src/verification/identity.ts';

const SECRET = new Uint8Array(32).fill(0x55);
const pseudonym = deriveVerifierPseudonym(SECRET);
const psiE = deriveEpochPseudonym(pseudonym, '2026-W20');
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
      epoch,
      epochPseudonym: psiE,
      credential: Object.freeze({
        body: Object.freeze({
          pseudonym,
          issuerId: 'issuer',
          tier: 'BASIC',
          validFromUtc: '2026-01-01T00:00:00.000Z',
          validUntilUtc: '2027-01-01T00:00:00.000Z',
        }),
        signatureSuiteId: 'sunrey-ed25519-v1',
        signatureHex: '0'.repeat(128),
      }),
      subjectConflicts: Object.freeze([]),
      languages: Object.freeze(['en']),
      registeredAtUtc: '2026-05-01T00:00:00.000Z',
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
    nullifier: deriveNullifier(psiE, claimId, epoch),
    rating: BALLOT_RATINGS.HELPFUL,
    p: q(50n, 100n),
    salt,
  });
}

describe('P6.3 commit–reveal ballots', () => {
  it('rejects duplicate nullifiers, bad windows, and unassigned verifiers', async () => {
    const store = new InMemoryBallotStore();
    const committed = await commitBallot({
      ballot: ballot('salt-a'),
      nowUtc: '2026-05-02T00:00:00.000Z',
      window,
      assignment,
      store,
    });
    await assert.rejects(() =>
      commitBallot({
        ballot: ballot('salt-a'),
        nowUtc: '2026-05-02T00:00:00.000Z',
        window,
        assignment,
        store,
      }),
    );
    await assert.rejects(() =>
      commitBallot({
        ballot: ballot('late'),
        nowUtc: '2026-05-04T00:00:00.000Z',
        window,
        assignment,
        store,
      }),
    );
    const otherPsi = deriveEpochPseudonym(pseudonym, '2026-W21');
    await assert.rejects(() =>
      commitBallot({
        ballot: { ...ballot('x'), epochPseudonym: otherPsi, nullifier: deriveNullifier(otherPsi, 'claim.ballot', epoch) },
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
    await commitBallot({ ballot: plain, nowUtc: '2026-05-02T00:00:00.000Z', window, assignment, store });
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
  });
});