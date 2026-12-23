import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  assignRank,
  buildAssignments,
  rederiveAssignments,
  type AssignableClaim,
} from '../src/verification/assignment.ts';
import { EpochBeaconChain, createFixtureBeaconSource, loadChainBeaconSource } from '../src/verification/beacon.ts';
import {
  VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE,
  epochPseudonym,
  verifierPseudonymFromSecret,
  type EpochVerifierRegistration,
} from '../src/verification/identity.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V1 } from '../src/verification/params.ts';

const SECRET = new Uint8Array(32).fill(0x44);
const psi = verifierPseudonymFromSecret(SECRET);
const psiE = epochPseudonym(psi, '2026-W10');

function registrant(
  epochPseudonymValue: string,
  epochId: string,
  tier: 'BASIC' | 'ESTABLISHED' = 'ESTABLISHED',
): EpochVerifierRegistration {
  return Object.freeze({
    sequence: 0,
    epochId,
    epochPseudonym: epochPseudonymValue,
    credentialIssuerMode: VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE,
    recordPseudonym: 'rp.' + epochPseudonymValue,
    issuerId: 'issuer.sim',
    tier,
    credentialDigest: 'aa'.repeat(32),
    subjectConflictIds: Object.freeze(['conflict.subject']),
    languages: Object.freeze(['en']),
    registeredAtUtc: asUtcInstant('2026-02-01T00:00:00.000Z'),
    registrationDigest: 'bb'.repeat(32),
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
    const params = SKYREY_VERIFICATION_PARAMS_TESTNET_V1;
    const registry = [registrant(psiE, '2026-W10'), registrant(epochPseudonym(psi, '2026-W11'), '2026-W10')];
    const recordA = buildAssignments({
      epoch: '2026-W10',
      beaconDigest: sealed.beaconDigest,
      k: params.assignKPerClaim,
      claims: [...claims].reverse(),
      registry,
    });
    const recordB = buildAssignments({
      epoch: '2026-W10',
      beaconDigest: sealed.beaconDigest,
      k: params.assignKPerClaim,
      claims,
      registry,
    });
    assert.equal(recordA.assignmentsRootDigest, recordB.assignmentsRootDigest);
    const again = rederiveAssignments(sealed.beaconDigest, registry, claims, '2026-W10', params.assignKPerClaim);
    assert.equal(again.assignmentsRootDigest, recordA.assignmentsRootDigest);
  });

  it('excludes conflicts, tier, language, and self-dealing', () => {
    const beacon = 'cd'.repeat(32);
    const basicOnly = registrant(epochPseudonym(psi, '2026-W12'), '2026-W12', 'BASIC');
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

describe('P6.2 chain beacon source', () => {
  it('reads a finalized block id over the node RPC shape and rejects unfinalized heights', async () => {
    const blockId = 'ab'.repeat(32);
    const get = async (path: string) => {
      if (path === '/v1/chain/blocks/finalized') return { height: 200, block_id: 'cd'.repeat(32) };
      if (path === '/v1/chain/blocks/136') return { height: 136, block_id: blockId };
      throw new Error(`unexpected path ${path}`);
    };
    const source = await loadChainBeaconSource({ get, height: 136n });
    const chain = new EpochBeaconChain();
    const record = chain.sealEpoch({ epoch: 'e1', epochStartHeight: 200n, lookbackBlocks: 64n, source });
    assert.equal(record.finalizedBlockHash, blockId);
    await assert.rejects(() => loadChainBeaconSource({ get, height: 201n }), /not finalized/);
  });
});

