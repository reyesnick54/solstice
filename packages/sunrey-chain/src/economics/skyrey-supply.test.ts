import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { auditSupply, verifyPolicy } from './auditor.ts';
import { nativeAssetConstitution, policyFor, registeredMonetaryAssetIds } from './constitution.ts';
import { burn, lock, transfer } from './operations.ts';
import {
  creditEmitEpoch,
  emissionOnlySupplyReconciles,
  emptyBook,
  positionOf,
  supplyReconciles,
} from './supply.ts';

describe('SkyRey supply accounting (Wave 1)', () => {
  it('constitution records emission-only SkyRey rules', () => {
    const constitution = nativeAssetConstitution('DEVELOPMENT_ACTIVE');
    assert.equal(constitution.assets.length, registeredMonetaryAssetIds().length);
    const skyrey = policyFor(constitution, 'SKYREY_COIN');
    assert.equal(skyrey.supplyModel, 'EMISSION_ONLY');
    assert.equal(skyrey.legalReviewState, 'RESEARCH_REQUIRED');
    assert.equal(skyrey.scoreBlindIssuance, true);
    assert.equal(skyrey.supplyConstraints.genesisSupply, 0n);
    assert.deepEqual(skyrey.permittedIssuanceClasses, ['EMIT_EPOCH']);
    assert.equal(verifyPolicy({ assetId: 'SKYREY_COIN' }).ok, true);
    const sunrey = policyFor(constitution, 'SUNREY_COIN');
    const moonrey = policyFor(constitution, 'MOONREY_COIN');
    assert.equal(sunrey.supplyModel, 'GENESIS_POST_GENESIS');
    assert.equal(moonrey.supplyModel, 'GENESIS_POST_GENESIS');
  });

  it('property-style sequence conserves SkyRey emission-only identity', () => {
    const constitution = nativeAssetConstitution('DEVELOPMENT_ACTIVE');
    let book = emptyBook('SKYREY_COIN', policyFor(constitution, 'SKYREY_COIN').policyVersion.versionId);
    let seed = 0x5151n;
    for (let step = 0; step < 80; step += 1) {
      seed = (seed * 1_103_515_245n + 12_345n) % 97n;
      const op = Number(seed % 5n);
      if (op === 0) {
        creditEmitEpoch(book, 'verifier', (seed % 50n) + 1n);
      } else if (op === 1 && book.circulating > 0n) {
        const qty = ((seed % 20n) + 1n) <= book.circulating ? (seed % 20n) + 1n : book.circulating;
        book = transfer(book, 'verifier', 'pool', qty);
      } else if (op === 2 && positionOf(book, 'pool').circulating > 0n) {
        const poolHeld = positionOf(book, 'pool').circulating;
        const qty = ((seed % 15n) + 1n) <= poolHeld ? (seed % 15n) + 1n : poolHeld;
        book = lock(book, 'pool', `lk-${step}`, qty, 'ORDER_RESERVATION');
      } else if (op === 3 && book.burned < book.issuedPostGenesis && book.circulating > 0n) {
        const qty = ((seed % 10n) + 1n) <= book.circulating ? (seed % 10n) + 1n : book.circulating;
        const burned = burn(book, 'verifier', qty, 'VOLUNTARY_USER_BURN');
        if (burned.ok) {
          book = burned.book;
        }
      }
      assert.equal(supplyReconciles(book), true);
      assert.equal(emissionOnlySupplyReconciles(book), true);
    }
  });

  it('auditor lists every registered asset and fails on planted credit', () => {
    const constitution = nativeAssetConstitution('DEVELOPMENT_ACTIVE');
    const books = registeredMonetaryAssetIds().map((assetId) => {
      const policy = policyFor(constitution, assetId);
      return emptyBook(assetId, policy.policyVersion.versionId);
    });
    const ok = auditSupply(books);
    assert.equal(ok.ok, true);
    assert.equal(ok.assets.length, registeredMonetaryAssetIds().length);
    assert.deepEqual(
      ok.assets.map((row) => row.assetId),
      [...registeredMonetaryAssetIds()],
    );

    const skyrey = books.find((row) => row.assetId === 'SKYREY_COIN')!;
    skyrey.circulating += 1n;
    const bad = auditSupply(books);
    assert.equal(bad.ok, false);
    const sunMoonOnly = auditSupply(books.filter((row) => row.assetId !== 'SKYREY_COIN'));
    assert.equal(sunMoonOnly.ok, false);
    assert.equal(sunMoonOnly.assets.length, registeredMonetaryAssetIds().length);
  });
});