import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  assignRank,
  buildAssignments,
  rederiveAssignments,
  type AssignableClaim,
} from '../src/verification/assignment.ts';
import { EpochBeaconChain, createFixtureBeaconSource } from '../src/verification/beacon.ts';
import { deriveEpochPseudonym, deriveVerifierPseudonym, type EpochRegistration } from '../src/verification/identity.ts';
import { buildSkyreyVerificationParamsV1 } from '../src/verification/params.ts';

const SECRET = new Uint8Array(32).fill(0x44);
const psi = deriveVerifierPseudonym(SECRET);
const psiE = deriveEpochPseudonym(psi, '2026-W10');

function registrant(epochPseudonym: typeof psiE, tier: 'BASIC' | 'ESTABLISHED' = 'ESTABLISHED'): EpochRegistration {
  return Object.freeze({
    epoch: '2026-W10',
    epochPseudonym,
    credential: Object.freeze({
      body: Object.freeze({
        pseudonym: psi,
        issuerId: 'issuer.sim',
        tier,
        validFromUtc: '2026-01-01T00:00:00.000Z',
        validUntilUtc: '2027-01-01T00:00:00.000Z',
      }),
      signatureSuiteId: 'sunrey-ed25519-v1',
      signatureHex: '0'.repeat(128),
    }),
    subjectConflicts: Object.freeze(['conflict.subject']),
    languages: Object.freeze(['en']),
    registeredAtUtc: '2026-02-01T00:00:00.000Z',
    registrationDigest: 'ab'.repeat(32),
  });
}

const claims: AssignableClaim[] = [
  Object.freeze({
    claimId: 'claim.z',
    claimKind: 'FACT',
    subjectId: 'subject.ok',
    languages: ['en'],
    proposerPseudonym: psiE,
  }),
  Object.freeze({ claimId: 'claim.a', claimKind: 'FACT', subjectId: 'subject.ok', languages: ['en'] }),
  Object.freeze({ claimId: 'claim.b', claimKind: 'VIEW', subjectId: 'subject.ok', languages: ['en'] }),
];

describe('P6.2 blind assignment', () => {
  it('assignment is order-independent and rederivable', () => {
    const beaconChain = new EpochBeaconChain();
    const source = createFixtureBeaconSource();
    const sealed = beaconChain.sealEpoch({
      epoch: '2026-W10',
      epochStartHeight: 1000n,
      lookbackBlocks: 64n,
      source,
    });
    const params = buildSkyreyVerificationParamsV1();
    const registry = [registrant(psiE), registrant(deriveEpochPseudonym(psi, '2026-W11'))];
    const recordA = buildAssignments({
      epoch: '2026-W10',
      beaconDigest: sealed.beaconDigest,
      k: params.assignmentPerClaim,
      claims: [...claims].reverse(),
      registry,
    });
    const recordB = buildAssignments({
      epoch: '2026-W10',
      beaconDigest: sealed.beaconDigest,
      k: params.assignmentPerClaim,
      claims,
      registry,
    });
    assert.equal(recordA.assignmentsRootDigest, recordB.assignmentsRootDigest);
    const again = rederiveAssignments(sealed.beaconDigest, registry, claims, '2026-W10', params.assignmentPerClaim);
    assert.equal(again.assignmentsRootDigest, recordA.assignmentsRootDigest);
  });

  it('excludes conflicts, tier, language, and self-dealing', () => {
    const beacon = 'cd'.repeat(32);
    const basicOnly = registrant(deriveEpochPseudonym(psi, '2026-W12'), 'BASIC');
    const record = buildAssignments({
      epoch: '2026-W12',
      beaconDigest: beacon,
      k: 2,
      claims: [
        Object.freeze({ claimId: 'c.view', claimKind: 'VIEW', subjectId: 's', languages: ['en'] }),
        Object.freeze({ claimId: 'c.fr', claimKind: 'FACT', subjectId: 's', languages: ['fr'] }),
        Object.freeze({ claimId: 'c.conflict', claimKind: 'FACT', subjectId: 'conflict.subject', languages: ['en'] }),
      ],
      registry: [basicOnly],
    });
    assert.equal(record.assignments.length, 0);
    assert.ok(record.shortfallClaims.length > 0);
    assert.notEqual(
      assignRank({ beaconDigest: beacon, epochPseudonym: psiE, claimId: 'x' }),
      assignRank({ beaconDigest: 'ef'.repeat(32), epochPseudonym: psiE, claimId: 'x' }),
    );
  });

  it('verification sources avoid Math.random', () => {
    const root = join(import.meta.dirname, '../src/verification');
    for (const file of readdirSync(root)) {
      if (!file.endsWith('.ts')) continue;
      const text = readFileSync(join(root, file), 'utf8');
      assert.doesNotMatch(text, /Math\.random/);
    }
  });
});