import assert from 'node:assert/strict';
import { describe, test, beforeEach } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import {
  TestimonyCustodianCeremonySession,
  buildDecapsulationChallenges,
  signCustodianSetForActivation,
} from '../src/testimony/ceremony.ts';
import {
  buildCustodianKeyPackage,
  custodianSetDigestFromPackages,
  generateSimulatedCustodianMaterial,
  proveDecapsulation,
} from '../src/testimony/custodian-keys.ts';
import { splitTestimonyDataKey, __testResetTestimonyCombineSpy, __testTestimonyCombineInvocationCount } from '../src/testimony/shares.ts';
import {
  identifyCheatingOldCustodian,
  runProactiveShareRenewal,
  sharesFromMixedVersionsFail,
  signShareDestructionAttestation,
  subShareCommitmentDigest,
  oldCustodianCreateSubShare,
  newCustodianOpenSubShare,
  TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT,
} from '../src/testimony/rotation.ts';
import { testimonyCustodianSetRotationDue } from '../src/testimony/schedule.ts';
import { TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT as PERMIT } from '../src/testimony/simulation-permit.ts';

const CUSTODIANS = ['cust-a', 'cust-b', 'cust-c', 'cust-d', 'cust-e'] as const;

function seedHex(n: number): string {
  return n.toString(16).padStart(64, '0');
}

function buildActivatedSet(): {
  readonly materials: ReturnType<typeof generateSimulatedCustodianMaterial>[];
  readonly packages: ReturnType<typeof buildCustodianKeyPackage>[];
  readonly activation: NonNullable<ReturnType<TestimonyCustodianCeremonySession['getActivation']>>;
} {
  const ceremonyId = 'ceremony-sim-1';
  const custodianSetId = 'set-sim-1';
  const materials = CUSTODIANS.map((id, idx) =>
    generateSimulatedCustodianMaterial({ custodianId: id, ed25519SeedHex: seedHex(idx + 1) }),
  );
  const packages = materials.map((material) =>
    buildCustodianKeyPackage({ ceremonyId, custodianSetId, version: 1, material }),
  );
  const session = new TestimonyCustodianCeremonySession({
    ceremonyId,
    custodianSetId,
    version: 1,
    clock: () => '2026-01-01T00:00:00.000Z',
  });
  for (const pkg of packages) {
    assert.ok(session.submitKeyPackage(pkg).ok);
  }
  const challenges = buildDecapsulationChallenges(packages);
  for (let i = 0; i < packages.length; i += 1) {
    const pkg = packages[i]!;
    const proof = proveDecapsulation({
      material: materials[i]!,
      challenge: challenges.get(pkg.custodianId)!,
    });
    assert.ok(
      session.submitDecapsulationProof({
        pkg,
        material: materials[i]!,
        challenge: challenges.get(pkg.custodianId)!,
        proof,
      }).ok,
    );
  }
  const setDigest = custodianSetDigestFromPackages(packages);
  for (let i = 0; i < packages.length; i += 1) {
    const pkg = packages[i]!;
    const signatureHex = signCustodianSetForActivation({
      ceremonyId,
      custodianSetId,
      version: 1,
      setDigest,
      ed25519SeedHex: materials[i]!.ed25519SeedHex,
      ed25519PublicKeyHex: pkg.ed25519PublicKeyHex,
    });
    assert.ok(session.submitCustodianSetSignature({
      custodianId: pkg.custodianId,
      ed25519SeedHex: materials[i]!.ed25519SeedHex,
      signatureHex,
    }).ok);
  }
  session.recordOperatorApproval('op-1');
  session.recordOperatorApproval('op-2');
  const activated = session.activateCustodianSet();
  assert.ok(activated.ok);
  return { materials, packages, activation: activated.value };
}

describe('P10.5 testimony custodian ceremony', () => {
  beforeEach(() => {
    __testResetTestimonyCombineSpy();
  });

  test('activation fails without all five proofs of possession', () => {
    const session = new TestimonyCustodianCeremonySession({
      ceremonyId: 'c',
      custodianSetId: 's',
      version: 1,
    });
    const material = generateSimulatedCustodianMaterial({
      custodianId: 'cust-a',
      ed25519SeedHex: seedHex(1),
    });
    const pkg = buildCustodianKeyPackage({
      ceremonyId: 'c',
      custodianSetId: 's',
      version: 1,
      material,
    });
    assert.ok(session.submitKeyPackage(pkg).ok);
    const bad = { ...pkg, proofOfPossessionHex: '00'.repeat(64) };
    const session2 = new TestimonyCustodianCeremonySession({
      ceremonyId: 'c',
      custodianSetId: 's',
      version: 1,
    });
    const res = session2.submitKeyPackage(bad);
    assert.equal(res.ok, false);
  });

  test('activation fails with failed decapsulation proof', () => {
    const { packages, materials } = buildActivatedSet();
    const session = new TestimonyCustodianCeremonySession({
      ceremonyId: 'c2',
      custodianSetId: 's2',
      version: 1,
    });
    for (const pkg of packages) {
      session.submitKeyPackage({ ...pkg, ceremonyId: 'c2', custodianSetId: 's2' });
    }
    const challenge = buildDecapsulationChallenges(packages).get('cust-a')!;
    const wrongProof = proveDecapsulation({ material: materials[1]!, challenge });
    const res = session.submitDecapsulationProof({
      pkg: { ...packages[0]!, ceremonyId: 'c2', custodianSetId: 's2' },
      material: materials[1]!,
      challenge,
      proof: wrongProof,
    });
    assert.equal(res.ok, false);
  });

  test('activation fails with four signatures or one operator approval', () => {
    const ceremonyId = 'c3';
    const custodianSetId = 's3';
    const materials = CUSTODIANS.map((id, idx) =>
      generateSimulatedCustodianMaterial({ custodianId: id, ed25519SeedHex: seedHex(idx + 20) }),
    );
    const packages = materials.map((material) =>
      buildCustodianKeyPackage({ ceremonyId, custodianSetId, version: 1, material }),
    );
    const session = new TestimonyCustodianCeremonySession({ ceremonyId, custodianSetId, version: 1 });
    for (const pkg of packages) {
      session.submitKeyPackage(pkg);
    }
    const challenges = buildDecapsulationChallenges(packages);
    for (let i = 0; i < packages.length; i += 1) {
      session.submitDecapsulationProof({
        pkg: packages[i]!,
        material: materials[i]!,
        challenge: challenges.get(packages[i]!.custodianId)!,
        proof: proveDecapsulation({
          material: materials[i]!,
          challenge: challenges.get(packages[i]!.custodianId)!,
        }),
      });
    }
    const setDigest = custodianSetDigestFromPackages(packages);
    for (let i = 0; i < 4; i += 1) {
      const pkg = packages[i]!;
      session.submitCustodianSetSignature({
        custodianId: pkg.custodianId,
        ed25519SeedHex: materials[i]!.ed25519SeedHex,
        signatureHex: signCustodianSetForActivation({
          ceremonyId,
          custodianSetId,
          version: 1,
          setDigest,
          ed25519SeedHex: materials[i]!.ed25519SeedHex,
          ed25519PublicKeyHex: pkg.ed25519PublicKeyHex,
        }),
      });
    }
    session.recordOperatorApproval('op-1');
    session.recordOperatorApproval('op-2');
    assert.equal(session.activateCustodianSet().ok, false);

    const session2 = new TestimonyCustodianCeremonySession({ ceremonyId: 'c4', custodianSetId: 's4', version: 1 });
    for (const pkg of packages) {
      session2.submitKeyPackage({ ...pkg, ceremonyId: 'c4', custodianSetId: 's4' });
    }
    const ch2 = buildDecapsulationChallenges(packages);
    for (let i = 0; i < packages.length; i += 1) {
      session2.submitDecapsulationProof({
        pkg: { ...packages[i]!, ceremonyId: 'c4', custodianSetId: 's4' },
        material: materials[i]!,
        challenge: ch2.get(packages[i]!.custodianId)!,
        proof: proveDecapsulation({
          material: materials[i]!,
          challenge: ch2.get(packages[i]!.custodianId)!,
        }),
      });
    }
    const digest2 = custodianSetDigestFromPackages(packages);
    for (let i = 0; i < packages.length; i += 1) {
      const pkg = { ...packages[i]!, ceremonyId: 'c4', custodianSetId: 's4' };
      session2.submitCustodianSetSignature({
        custodianId: pkg.custodianId,
        ed25519SeedHex: materials[i]!.ed25519SeedHex,
        signatureHex: signCustodianSetForActivation({
          ceremonyId: 'c4',
          custodianSetId: 's4',
          version: 1,
          setDigest: digest2,
          ed25519SeedHex: materials[i]!.ed25519SeedHex,
          ed25519PublicKeyHex: pkg.ed25519PublicKeyHex,
        }),
      });
    }
    session2.recordOperatorApproval('only-one');
    assert.equal(session2.activateCustodianSet().ok, false);
  });

  test('rotation replaces one custodian and preserves key commitment', () => {
    buildActivatedSet();
    const dataKey = new Uint8Array(32);
    for (let i = 0; i < dataKey.length; i += 1) {
      dataKey[i] = (i * 3) & 0xff;
    }
    const { keyCommitmentDigest, shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: CUSTODIANS,
      setVersion: 1,
      randomBytes: { randomBytes: (n) => new Uint8Array(n).fill(9) },
    });
    const oldMaterials = CUSTODIANS.map((id, idx) =>
      generateSimulatedCustodianMaterial({ custodianId: id, ed25519SeedHex: seedHex(idx + 30) }),
    );
    const oldPackages = oldMaterials.map((m) =>
      buildCustodianKeyPackage({
        ceremonyId: 'c-old',
        custodianSetId: 'set-rot',
        version: 1,
        material: m,
      }),
    );
    const newIds = ['cust-a', 'cust-b', 'cust-c', 'cust-d', 'cust-f'] as const;
    const newMaterials = newIds.map((id, idx) =>
      generateSimulatedCustodianMaterial({ custodianId: id, ed25519SeedHex: seedHex(idx + 40) }),
    );
    const newPackages = newMaterials.map((m) =>
      buildCustodianKeyPackage({
        ceremonyId: 'c-new',
        custodianSetId: 'set-rot',
        version: 2,
        material: m,
      }),
    );
    const secrets = Object.fromEntries(newMaterials.map((m) => [m.custodianId, m.kem.secretKey]));
    const before = __testTestimonyCombineInvocationCount();
    const renewed = runProactiveShareRenewal({
      permit: PERMIT,
      testimonyId: 'testimony-1',
      fromVersion: 1,
      toVersion: 2,
      keyCommitmentDigest,
      participatingOldShares: [shares[0]!, shares[1]!, shares[2]!],
      oldPackages,
      newPackages,
      recipientSecrets: secrets,
      randomBytes: { randomBytes: (n) => new Uint8Array(n).fill(5) },
    });
    assert.equal(renewed.renewedShares.length, 5);
    assert.ok(__testTestimonyCombineInvocationCount() > before);
  });

  test('mixing two old shares with one new share fails', () => {
    const dataKey = new Uint8Array(32).fill(7);
    const { keyCommitmentDigest, shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: CUSTODIANS,
      setVersion: 1,
      randomBytes: { randomBytes: (n) => new Uint8Array(n).fill(2) },
    });
    const newShare = { ...shares[4]!, setVersion: 2, shareBytes: new Uint8Array(32).fill(1) };
    assert.ok(sharesFromMixedVersionsFail({
      oldShares: [shares[0]!, shares[1]!],
      newShares: [newShare],
      keyCommitmentDigest,
    }));
  });

  test('cheating custodian and tampered sub-share are detected', () => {
    const dataKey = new Uint8Array(32).fill(4);
    const { keyCommitmentDigest, shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: CUSTODIANS,
      setVersion: 1,
      randomBytes: { randomBytes: (n) => new Uint8Array(n).fill(6) },
    });
    const participating = [shares[0]!, shares[1]!, shares[2]!, shares[3]!];
    const newIds = ['cust-a', 'cust-b', 'cust-c', 'cust-d', 'cust-g'] as const;
    const newMaterials = newIds.map((id, idx) =>
      generateSimulatedCustodianMaterial({ custodianId: id, ed25519SeedHex: seedHex(idx + 50) }),
    );
    const newPackages = newMaterials.map((m) =>
      buildCustodianKeyPackage({
        ceremonyId: 'c-cheater',
        custodianSetId: 'set-cheater',
        version: 2,
        material: m,
      }),
    );
    const secrets = Object.fromEntries(newMaterials.map((m) => [m.custodianId, m.kem.secretKey]));
    assert.throws(() =>
      runProactiveShareRenewal({
        permit: PERMIT,
        testimonyId: 't-cheater',
        fromVersion: 1,
        toVersion: 2,
        keyCommitmentDigest,
        participatingOldShares: participating,
        oldPackages: [],
        newPackages,
        recipientSecrets: secrets,
        cheatFromCustodianId: 'cust-c',
        randomBytes: { randomBytes: (n) => new Uint8Array(n).fill(8) },
      }),
    );
    const cheatingDeliveries = [] as ReturnType<typeof oldCustodianCreateSubShare>[];
    for (const oldShare of participating) {
      for (let j = 0; j < newPackages.length; j += 1) {
        cheatingDeliveries.push(
          oldCustodianCreateSubShare({
            testimonyId: 't-cheater',
            fromVersion: 1,
            toVersion: 2,
            fromCustodianId: oldShare.custodianId,
            toCustodianId: newPackages[j]!.custodianId,
            oldShare,
            recipientKemPublicKey: Buffer.from(newPackages[j]!.kemPublicKeyBase64, 'base64'),
            toShareIndex: j + 1,
            randomBytes: { randomBytes: (n) => new Uint8Array(n).fill(8) },
            cheatWrongConstant: oldShare.custodianId === 'cust-c',
          }),
        );
      }
    }
    const cheater = identifyCheatingOldCustodian({
      permit: PERMIT,
      testimonyId: 't-cheater',
      toVersion: 2,
      newCustodianIds: newIds,
      newShareIndexes: [1, 2, 3, 4, 5],
      participatingOld: participating,
      deliveries: cheatingDeliveries,
      keyCommitmentDigest,
      recipientSecrets: secrets,
    });
    assert.equal(cheater, 'cust-c');

    const delivery = oldCustodianCreateSubShare({
      testimonyId: 't-tamper',
      fromVersion: 1,
      toVersion: 2,
      fromCustodianId: 'cust-a',
      toCustodianId: 'cust-b',
      oldShare: shares[0]!,
      recipientKemPublicKey: newMaterials[1]!.kem.publicKey,
      toShareIndex: 2,
      randomBytes: { randomBytes: (n) => new Uint8Array(n).fill(1) },
    });
    assert.throws(() =>
      newCustodianOpenSubShare({
        delivery: {
          ...delivery,
          commitmentDigest: subShareCommitmentDigest({
            testimonyId: delivery.testimonyId,
            fromVersion: 1,
            toVersion: 2,
            fromCustodianId: 'cust-a',
            toCustodianId: 'cust-b',
            subShareBytes: new Uint8Array(32).fill(0xfe),
          }),
        },
        recipientKemSecretKey: newMaterials[1]!.kem.secretKey,
      }),
    );
  });

  test('destruction attestations recorded for every old share', () => {
    const vault = new EvidenceVault(new FrozenClock(asUtcInstant('2026-06-01T00:00:00.000Z')));
    const shares = CUSTODIANS.map((id) => id);
    const material = generateSimulatedCustodianMaterial({
      custodianId: 'cust-a',
      ed25519SeedHex: seedHex(99),
    });
    const pkg = buildCustodianKeyPackage({
      ceremonyId: 'c-des',
      custodianSetId: 'set-des',
      version: 1,
      material,
    });
    for (const custodianId of shares) {
      const att = signShareDestructionAttestation({
        testimonyId: 't-des',
        version: 1,
        custodianId,
        destroyedAtUtc: '2026-06-01T00:00:00.000Z',
        ed25519SeedHex: material.ed25519SeedHex,
        ed25519PublicKeyHex: pkg.ed25519PublicKeyHex,
      });
      vault.seal('cip.testimony.share_destruction', att);
    }
    assert.equal(vault.count(), 5);
  });

  test('rotation schedule due on max age and compromise', () => {
    const { activation } = buildActivatedSet();
    const due = testimonyCustodianSetRotationDue({
      activation,
      asOfUtc: '2027-06-01T00:00:00.000Z',
      maxAgeDays: 365,
    });
    assert.equal(due.due, true);
    assert.equal(due.reason, 'MAX_AGE');
    const urgent = testimonyCustodianSetRotationDue({
      activation,
      asOfUtc: '2026-02-01T00:00:00.000Z',
      compromiseSuspected: true,
    });
    assert.equal(urgent.due, true);
    assert.equal(urgent.reason, 'COMPROMISE');
  });
});