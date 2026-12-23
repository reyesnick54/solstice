import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { lintSkyReyCipSource } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';

const REPO_ROOT = join(import.meta.dirname, '../../..');
import {
  createSimulationVerifierCredentialPort,
  fixtureIssuerSeedHex,
  issuerPublicKeyFromSeed,
} from '../src/verification/credential.ts';
import {
  deriveEpochPseudonym,
  deriveNullifier,
  deriveVerifierPseudonym,
  EpochVerifierRegistry,
  VerifierIssuerRegistry,
  type VerifierPseudonym,
} from '../src/verification/identity.ts';

const SECRET_A = new Uint8Array(32).fill(0x11);
const SECRET_B = new Uint8Array(32).fill(0x22);

describe('P6.1 verifier identity', () => {
  it('pseudonyms and nullifiers are deterministic and epoch-scoped', () => {
    const psi = deriveVerifierPseudonym(SECRET_A);
    const psiB = deriveVerifierPseudonym(SECRET_B);
    assert.notEqual(psi, psiB);
    const e1 = deriveEpochPseudonym(psi, '2026-W01');
    const e2 = deriveEpochPseudonym(psi, '2026-W02');
    assert.notEqual(e1, e2);
    const n1 = deriveNullifier(e1, 'claim.alpha', '2026-W01');
    const n2 = deriveNullifier(e1, 'claim.beta', '2026-W01');
    assert.notEqual(n1, n2);
  });

  it('issuer registry requires two approvers and replays identically', () => {
    const registry = new VerifierIssuerRegistry();
    const seed = fixtureIssuerSeedHex('issuer.a');
    const pub = issuerPublicKeyFromSeed(seed, 'issuer.a');
    registry.apply({ op: 'ADD', issuerId: 'issuer.a', suiteId: 'sunrey-ed25519-v1', publicKeyHex: pub, approvers: ['a', 'b'] });
    assert.throws(() =>
      registry.apply({ op: 'ADD', issuerId: 'issuer.a', suiteId: 'sunrey-ed25519-v1', publicKeyHex: pub, approvers: ['a'] }),
    );
    const digestA = registry.snapshotDigest();
    const replay = new VerifierIssuerRegistry();
    replay.apply({ op: 'ADD', issuerId: 'issuer.a', suiteId: 'sunrey-ed25519-v1', publicKeyHex: pub, approvers: ['b', 'a'] });
    assert.equal(replay.snapshotDigest(), digestA);
  });

  it('rejects expired, forged, and unregistered issuer credentials', () => {
    const issuerRegistry = new VerifierIssuerRegistry();
    const seed = fixtureIssuerSeedHex('issuer.sim');
    const pub = issuerPublicKeyFromSeed(seed, 'issuer.sim');
    issuerRegistry.apply({
      op: 'ADD',
      issuerId: 'issuer.sim',
      suiteId: 'sunrey-ed25519-v1',
      publicKeyHex: pub,
      approvers: ['ops.a', 'ops.b'],
    });
    const port = createSimulationVerifierCredentialPort({ issuerId: 'issuer.sim', seedHex: seed, publicKeyHex: pub });
    const pseudonym = deriveVerifierPseudonym(SECRET_A);
    const good = port.sign({
      pseudonym,
      issuerId: 'issuer.sim',
      tier: 'BASIC',
      validFromUtc: '2026-01-01T00:00:00.000Z',
      validUntilUtc: '2027-01-01T00:00:00.000Z',
    });
    const epochRegistry = new EpochVerifierRegistry();
    const psiE = deriveEpochPseudonym(pseudonym, '2026-W01');
    epochRegistry.register({
      epoch: '2026-W01',
      epochPseudonym: psiE,
      credential: good,
      credentialPort: port,
      issuerRegistry,
      nowUtc: '2026-02-01T00:00:00.000Z',
      subjectConflicts: [],
      languages: ['en'],
    });
    assert.throws(() =>
      epochRegistry.register({
        epoch: '2026-W01',
        epochPseudonym: psiE,
        credential: good,
        credentialPort: port,
        issuerRegistry,
        nowUtc: '2026-02-01T00:00:00.000Z',
        subjectConflicts: [],
        languages: ['en'],
      }),
    );
    const expired = port.sign({ ...good.body, validUntilUtc: '2026-01-01T00:00:00.000Z' });
    assert.throws(() =>
      epochRegistry.register({
        epoch: '2026-W02',
        epochPseudonym: deriveEpochPseudonym(pseudonym, '2026-W02'),
        credential: expired,
        credentialPort: port,
        issuerRegistry,
        nowUtc: '2026-06-01T00:00:00.000Z',
        subjectConflicts: [],
        languages: ['en'],
      }),
    );
    const badPort = createSimulationVerifierCredentialPort({
      issuerId: 'issuer.sim',
      seedHex: fixtureIssuerSeedHex('other'),
      publicKeyHex: issuerPublicKeyFromSeed(fixtureIssuerSeedHex('other'), 'issuer.sim'),
    });
    assert.throws(() =>
      epochRegistry.register({
        epoch: '2026-W03',
        epochPseudonym: deriveEpochPseudonym(pseudonym, '2026-W03'),
        credential: badPort.sign(good.body),
        credentialPort: port,
        issuerRegistry,
        nowUtc: '2026-02-01T00:00:00.000Z',
        subjectConflicts: [],
        languages: ['en'],
      }),
    );
    const unknownIssuer = port.sign({ ...good.body, issuerId: 'missing' });
    assert.throws(() =>
      epochRegistry.register({
        epoch: '2026-W04',
        epochPseudonym: deriveEpochPseudonym(pseudonym, '2026-W04'),
        credential: unknownIssuer,
        credentialPort: port,
        issuerRegistry,
        nowUtc: '2026-02-01T00:00:00.000Z',
        subjectConflicts: [],
        languages: ['en'],
      }),
    );
  });

  it('linter catches injected identity field adjacent to pseudonym', () => {
    const rel = 'packages/civic-integrity/src/verification/fixture-bad-identity.ts';
    const source = 'export type Bad = { readonly email: string; readonly pseudonym: VerifierPseudonym };\n';
    const hit = lintSkyReyCipSource(rel, source, REPO_ROOT).find((r) => r.rule === 'cip-i3-verification-identity-adjacency');
    assert.ok(hit);
  });
});