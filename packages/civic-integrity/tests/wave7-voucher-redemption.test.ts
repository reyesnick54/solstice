import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { issueBlindSkyReyVoucher } from '../src/privacy/vouchers/issue.ts';
import { redeemBlindSkyReyVoucher, resetVoucherLedgerForTest } from '../src/privacy/vouchers/redeem.ts';

function seed(label: string): Uint8Array {
  return createHash('sha256').update(`fixture:${label}`).digest();
}

describe('P7.6 blind SkyRey voucher redemption', () => {
  it('redeems a blind voucher once and rejects double spend', () => {
    resetVoucherLedgerForTest();
    const signer = seed('settlement-signer');
    const voucher = issueBlindSkyReyVoucher({
      epochId: 'epoch.w7.1',
      settlementDigest: 'a'.repeat(64),
      contribution: { epochPseudonym: 'psi.hidden', deltaRMinor: 2_500_000n },
      settlementSignerSeed: signer,
      holderBlindingFactor: seed('holder-blind'),
    });
    const first = redeemBlindSkyReyVoucher({ voucher, settlementSignerSeed: signer });
    assert.equal(first.ok, true);
    if (first.ok) {
      assert.equal(first.creditedMinor, 2_500_000n);
    }
  const again = redeemBlindSkyReyVoucher({ voucher, settlementSignerSeed: signer });
    assert.equal(again.ok, false);
    if (!again.ok) assert.equal(again.code, 'VOUCHER_ALREADY_SPENT');
  });

  it('never stores epochPseudonym on the voucher', () => {
    const voucher = issueBlindSkyReyVoucher({
      epochId: 'epoch.w7.2',
      settlementDigest: 'b'.repeat(64),
      contribution: { epochPseudonym: 'psi.must-not-appear', deltaRMinor: 1n },
      settlementSignerSeed: seed('s'),
      holderBlindingFactor: seed('b'),
    });
    assert.equal('epochPseudonym' in voucher, false);
    assert.equal(Object.hasOwn(voucher, 'epochPseudonym'), false);
    const wire = `${voucher.schemaVersion}:${voucher.serialDigest}:${voucher.epochSettlementDigest}`;
    assert.equal(wire.includes('psi.must-not-appear'), false);
  });
});