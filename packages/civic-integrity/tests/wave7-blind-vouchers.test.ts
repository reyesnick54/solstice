import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { buildBlindVoucherIssuanceManifestV1 } from '../src/privacy/vouchers/issuance-digest.ts';
import { issueBlindSkyReyVoucher } from '../src/privacy/vouchers/issue.ts';
import { redeemBlindSkyReyVoucher, resetVoucherLedgerForTest } from '../src/privacy/vouchers/redeem.ts';

function seed(label: string): Uint8Array {
  return createHash('sha256').update(`fixture:${label}`).digest();
}

describe('P7.5 blind SkyRey vouchers', () => {
  it('issues vouchers from settled work without recording epochPseudonym on the wire', () => {
    const settlementDigest = 'a'.repeat(64);
    const signer = seed('settlement-signer');
    const vouchers = [
      issueBlindSkyReyVoucher({
        epochId: 'epoch.w7.5.a',
        settlementDigest,
        contribution: { epochPseudonym: 'psi.hidden.1', deltaRMinor: 1_000_000n },
        settlementSignerSeed: signer,
        holderBlindingFactor: seed('holder-1'),
      }),
      issueBlindSkyReyVoucher({
        epochId: 'epoch.w7.5.a',
        settlementDigest,
        contribution: { epochPseudonym: 'psi.hidden.2', deltaRMinor: 2_500_000n },
        settlementSignerSeed: signer,
        holderBlindingFactor: seed('holder-2'),
      }),
    ];
    for (const voucher of vouchers) {
      assert.equal('epochPseudonym' in voucher, false);
      const wire = `${voucher.schemaVersion}:${voucher.serialDigest}:${voucher.epochSettlementDigest}:${voucher.signatureHex}`;
      assert.equal(wire.includes('psi.hidden'), false);
      assert.equal(voucher.epochSettlementDigest, settlementDigest);
    }
    const manifest = buildBlindVoucherIssuanceManifestV1({ epochSettlementDigest: settlementDigest, vouchers });
    assert.deepEqual(manifest.denominationCounts, [
      { denominationMinor: '1000000', count: 1 },
      { denominationMinor: '2500000', count: 1 },
    ]);
    assert.equal(manifest.manifestDigest.length, 64);
    const again = buildBlindVoucherIssuanceManifestV1({ epochSettlementDigest: settlementDigest, vouchers });
    assert.equal(manifest.manifestDigest, again.manifestDigest);
  });

  it('redeems blind vouchers against the settlement signer and rejects forgeries', () => {
    resetVoucherLedgerForTest();
    const settlementDigest = 'c'.repeat(64);
    const signer = seed('signer-ok');
    const voucher = issueBlindSkyReyVoucher({
      epochId: 'epoch.w7.5.b',
      settlementDigest,
      contribution: { epochPseudonym: 'psi.redemption', deltaRMinor: 42n },
      settlementSignerSeed: signer,
      holderBlindingFactor: seed('blind'),
    });
    assert.equal(redeemBlindSkyReyVoucher({ voucher, settlementSignerSeed: seed('wrong') }).ok, false);
    const ok = redeemBlindSkyReyVoucher({ voucher, settlementSignerSeed: signer });
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.creditedMinor, 42n);
  });

  it('keeps serial digests unlinkable across holders with the same contribution shape', () => {
    const settlementDigest = 'd'.repeat(64);
    const signer = seed('signer-serial');
    const contribution = { epochPseudonym: 'psi.same', deltaRMinor: 99n };
    const a = issueBlindSkyReyVoucher({
      epochId: 'epoch.w7.5.c',
      settlementDigest,
      contribution,
      settlementSignerSeed: signer,
      holderBlindingFactor: seed('holder-a'),
    });
    const b = issueBlindSkyReyVoucher({
      epochId: 'epoch.w7.5.c',
      settlementDigest,
      contribution,
      settlementSignerSeed: signer,
      holderBlindingFactor: seed('holder-b'),
    });
    assert.notEqual(a.serialDigest, b.serialDigest);
    assert.equal(a.denominationMinor, b.denominationMinor);
  });
});