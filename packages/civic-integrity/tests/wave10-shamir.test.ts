import assert from 'node:assert/strict';
import { describe, it, test } from 'node:test';

import {
  gf256Add,
  gf256Add as gf256AddSec,
  gf256Mul,
  secureRandomBytes,
  shamirCombineShares,
  shamirLagrangeCoefficientAtZero,
  shamirRandomPolynomialWithConstant,
  shamirSplitSecret,
  type ShamirShareV1,
} from '@solstice/security';

import {
  CUSTODIAN_SET_SCHEMA,
  applyShamirCustodyToIntake,
  buildSimulationCustodianDirectory,
  buildSimulationCustodianSetV1,
  openCustodianShare,
  reconstructDataKeyFromShares,
  reconstructWithShareDiagnosis,
  sealTestimonyAtPartner,
  validateCustodianSet,
  verifyCustodianShareOnReceipt,
  type CustodianSetV1,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';
import { verifyTestimonyShareCommitment } from '../src/testimony/share-commitment.ts';
import {
  combineTestimonySharesForVerification,
  splitTestimonyDataKey,
} from '../src/testimony/shares.ts';
import { simulationReconstructTestimonyDataKey } from '../src/testimony/simulation-reconstruct.ts';
import { TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT } from '../src/testimony/simulation-permit.ts';
import { testimonyDataKeyDigest, verifyTestimonyDataKeyCommitment } from '../src/testimony/key-commitment.ts';

const CUSTODIANS = ['cust-a', 'cust-b', 'cust-c', 'cust-d', 'cust-e'] as const;

function evalDegreeTwoAt(secret: number, a1: number, a2: number, x: number): number {
  let result = secret & 0xff;
  let xPow = 1;
  for (const coeff of [a1, a2]) {
    xPow = gf256Mul(xPow, x & 0xff);
    result = gf256Add(result, gf256Mul(coeff & 0xff, xPow));
  }
  return result & 0xff;
}

function corruptShare(shares: ShamirShareV1[], x: number): ShamirShareV1[] {
  return shares.map((share) => {
    if (share.shareIndex !== x) return share;
    const shareBytes = new Uint8Array(share.shareBytes);
    shareBytes[0]! ^= 0x01;
    return { ...share, shareBytes };
  });
}

function toSharesV1(rows: { x: number; y: Uint8Array }[]): ShamirShareV1[] {
  return rows.map((row) => ({
    schemaVersion: 'security.shamir.share.v1' as const,
    shareIndex: row.x,
    shareBytes: row.y,
  }));
}

describe('Wave 10 Shamir custody (P10.4)', () => {
  it('perfect secrecy for one byte: two shares allow all 256 candidate secrets', () => {
    const x1 = 1;
    const x2 = 2;
    const y1 = 0x11;
    const y2 = 0x22;
    let matches = 0;
    for (let secret = 0; secret < 256; secret += 1) {
      let consistent = false;
      for (let a1 = 0; a1 < 256; a1 += 1) {
        for (let a2 = 0; a2 < 256; a2 += 1) {
          if (evalDegreeTwoAt(secret, a1, a2, x1) === y1 && evalDegreeTwoAt(secret, a1, a2, x2) === y2) {
            consistent = true;
            break;
          }
        }
        if (consistent) break;
      }
      if (consistent) matches += 1;
    }
    assert.equal(matches, 256);
  });

  it('detects a corrupted share via commitments and identifies it with four shares', () => {
    const set = buildSimulationCustodianSetV1();
    const directory = buildSimulationCustodianDirectory();
    const commitmentKey = secureRandomBytes(32);
    const intake = sealTestimonyAtPartner({
      testimonyId: 'tst_custody',
      partnerId: 'partner_sim',
      custodianSetId: set.custodianSetId,
      custodianSetVersion: set.version,
      monthBucket: '2025-12',
      commitmentKey,
      contentSalt: secureRandomBytes(32),
      plaintext: testimonyPlaintext(Buffer.from('custody envelope bytes')),
    });
    const salts = Object.fromEntries(
      set.custodians.map((c) => [c.custodianId, secureRandomBytes(32)]),
    );
    const custodied = applyShamirCustodyToIntake({
      intake,
      custodianSet: set,
      shareSalts: salts,
    });
    const openedShares = toSharesV1(
      custodied.wrappedShares.map((wrapped) => {
        const sim = directory.find((c) => c.custodianId === wrapped.custodianId)!;
        const y = openCustodianShare({
          wrapped,
          custodianSecretKey: sim.kemSecretKey,
          testimonyId: intake.partnerEnvelope.testimonyId,
          custodianSetId: set.custodianSetId,
          version: set.version,
        });
        return { x: wrapped.x, y };
      }),
    );
    const rebuilt = reconstructDataKeyFromShares(openedShares.slice(0, 3));
    assert.equal(Buffer.from(rebuilt).toString('base64'), intake.dataKeyBase64);

    const badWrapped = custodied.wrappedShares[3]!;
    const badShareBytes = new Uint8Array(openedShares[3]!.shareBytes);
    badShareBytes[0]! ^= 0x01;
    assert.equal(verifyCustodianShareOnReceipt(badWrapped, badShareBytes), false);

    const fourShares = corruptShare(openedShares.slice(0, 4), openedShares[3]!.shareIndex);
    const diag = reconstructWithShareDiagnosis(fourShares, 3);
    assert.equal(diag.badShareX, openedShares[3]!.shareIndex);
  });

  it('rejects custodian sets that let a single state or SunRey control a quorum', () => {
    const good = buildSimulationCustodianSetV1();
    validateCustodianSet(good);
    const clone = (base: CustodianSetV1, custodianSetId: string, map: (c: CustodianSetV1['custodians'][number], i: number) => CustodianSetV1['custodians'][number]) =>
      ({
        ...base,
        custodianSetId,
        custodians: base.custodians.map(map) as unknown as CustodianSetV1['custodians'],
      }) satisfies CustodianSetV1;

    assert.throws(
      () =>
        validateCustodianSet(
          clone(buildSimulationCustodianSetV1(3), 'two.jurisdictions', (c, i) =>
            i >= 0 && i <= 3 ? { ...c, jurisdiction: 'CH' } : { ...c, jurisdiction: 'CA' },
          ),
        ),
      /at least three distinct jurisdictions/,
    );
    assert.throws(
      () =>
        validateCustodianSet(
          clone(buildSimulationCustodianSetV1(4), 'two.sunrey', (c, i) =>
            i >= 3 ? { ...c, operatorKind: 'SUNREY' } : c,
          ),
        ),
      /at most one SUNREY custodian/,
    );
    assert.throws(
      () =>
        validateCustodianSet(
          clone(buildSimulationCustodianSetV1(5), 'three.us', (c, i) =>
            i >= 2 ? { ...c, jurisdiction: 'US' } : c,
          ),
        ),
      /three or more custodians/,
    );
    assert.equal(good.schema, CUSTODIAN_SET_SCHEMA);
  });
});

describe('P10.4 Shamir GF(2^8) testimony data keys (main shares module)', () => {
  test('GF256 known product (AES field)', () => {
    assert.equal(gf256Mul(0x57, 0x13), 0xfe);
  });

  test('3-of-5 split preserves key commitment', () => {
    const dataKey = new Uint8Array(32);
    for (let i = 0; i < dataKey.length; i += 1) {
      dataKey[i] = (i * 11) & 0xff;
    }
    const { keyCommitmentDigest, shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: CUSTODIANS,
      setVersion: 1,
      randomBytes: {
        randomBytes: (n) => {
          const b = new Uint8Array(n);
          for (let i = 0; i < n; i += 1) {
            b[i] = (i + 1) & 0xff;
          }
          return b;
        },
      },
    });
    assert.equal(keyCommitmentDigest, testimonyDataKeyDigest(dataKey));
    const subset = [shares[0]!, shares[2]!, shares[4]!];
    const recovered = combineTestimonySharesForVerification({ shares: subset });
    assert.ok(verifyTestimonyDataKeyCommitment(recovered, keyCommitmentDigest));
    const sim = simulationReconstructTestimonyDataKey({
      permit: TESTIMONY_SIMULATION_RECONSTRUCT_PERMIT,
      shares: subset,
      expectedCommitmentDigest: keyCommitmentDigest,
    });
    assert.deepEqual(sim, dataKey);
  });

  test('Lagrange coefficients at zero sum to unity in GF(2^8)', () => {
    const xs = [1, 2, 3];
    let sum = 0;
    for (const xi of xs) {
      sum = gf256AddSec(sum, shamirLagrangeCoefficientAtZero(xs, xi));
    }
    assert.equal(sum, 1);
  });
});