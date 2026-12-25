import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gf256Add, gf256Mul, secureRandomBytes } from '@solstice/security';
import type { ShamirShareV1 } from '@solstice/security';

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
    assert.equal(
      verifyTestimonyShareCommitment({
        custodianId: badWrapped.custodianId,
        x: badWrapped.x,
        shareBytes: badShareBytes,
        shareSalt: Buffer.from(badWrapped.shareSaltBase64, 'base64'),
        expectedDigest: badWrapped.shareCommitmentDigest,
      }),
      false,
    );

    const fourShares = corruptShare(openedShares.slice(0, 4), openedShares[3]!.shareIndex);
    const diag = reconstructWithShareDiagnosis(fourShares, 3);
    assert.equal(diag.badShareX, openedShares[3]!.shareIndex);
    const goodTriple = reconstructDataKeyFromShares(
      fourShares.filter((s) => s.shareIndex !== diag.badShareX).slice(0, 3),
    );
    assert.equal(Buffer.from(goodTriple).toString('base64'), intake.dataKeyBase64);
  });

  it('rejects custodian sets that let a single state or SunRey control a quorum', () => {
    const good = buildSimulationCustodianSetV1();
    validateCustodianSet(good);
    assert.throws(
      () =>
        validateCustodianSet(
          (() => {
            const base = buildSimulationCustodianSetV1(3);
            const custodians = [...base.custodians] as CustodianSetV1['custodians'];
            custodians[1] = { ...custodians[1]!, jurisdiction: 'CH' };
            custodians[2] = { ...custodians[2]!, jurisdiction: 'CH' };
            custodians[3] = { ...custodians[3]!, jurisdiction: 'CH' };
            custodians[4] = { ...custodians[4]!, jurisdiction: 'CA' };
            return { ...base, custodianSetId: 'two.jurisdictions', custodians };
          })(),
        ),
      /at least three distinct jurisdictions/,
    );
    assert.throws(
      () =>
        validateCustodianSet(
          (() => {
            const base = buildSimulationCustodianSetV1(4);
            const custodians = [...base.custodians] as CustodianSetV1['custodians'];
            custodians[4] = { ...custodians[4]!, operatorKind: 'SUNREY' };
            custodians[3] = { ...custodians[3]!, operatorKind: 'SUNREY' };
            return { ...base, custodianSetId: 'two.sunrey', custodians };
          })(),
        ),
      /at most one SUNREY custodian/,
    );
    assert.throws(
      () =>
        validateCustodianSet(
          (() => {
            const base = buildSimulationCustodianSetV1(5);
            const custodians = [...base.custodians] as CustodianSetV1['custodians'];
            custodians[4] = { ...custodians[4]!, jurisdiction: 'US' };
            custodians[3] = { ...custodians[3]!, jurisdiction: 'US' };
            custodians[2] = { ...custodians[2]!, jurisdiction: 'US' };
            return { ...base, custodianSetId: 'three.us', custodians };
          })(),
        ),
      /three or more custodians/,
    );
    assert.equal(good.schema, CUSTODIAN_SET_SCHEMA);
  });
});