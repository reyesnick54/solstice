import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  blindVoucherDistributionRootSentinel,
  EMIT_EPOCH_TX_VERSION_V3,
  SKYREY_COIN_ID,
  SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
  validateEmitEpochPayload,
} from '@solstice/sunrey-chain/native-assets/emit-epoch';
import {
  encodeRedeemVoucherPayload,
  validateRedeemVoucherPayload,
} from '@solstice/sunrey-chain/native-assets/redeem-voucher';
import { buildBlindVoucherIssuanceManifestV1 } from '../src/privacy/vouchers/issuance-digest.ts';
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

  it('builds EMIT_EPOCH v3 and redeem voucher wire payloads from issued vouchers', () => {
    const settlementDigest = 'd'.repeat(64);
    const signer = seed('settlement-signer');
    const voucher = issueBlindSkyReyVoucher({
      epochId: 'epoch.w7.3',
      settlementDigest,
      contribution: { epochPseudonym: 'psi.wire', deltaRMinor: 1_250_000n },
      settlementSignerSeed: signer,
      holderBlindingFactor: seed('wire-blind'),
    });
    const manifest = buildBlindVoucherIssuanceManifestV1({ epochSettlementDigest: settlementDigest, vouchers: [voucher] });
    const manifestBytes = Buffer.from(manifest.manifestDigest, 'hex');
    const settlementRoot = Buffer.alloc(32, 0x22);
    const emissionRecord = Buffer.alloc(32, 0x33);
    const emit = validateEmitEpochPayload({
      version: EMIT_EPOCH_TX_VERSION_V3,
      assetId: SKYREY_COIN_ID,
      epoch: 1n,
      settlementRootDigest: settlementRoot,
      voucherIssuanceManifestDigest: manifestBytes,
      emissionRecordDigest: emissionRecord,
      totalQuantity: 1_250_000n,
      distributionRoot: blindVoucherDistributionRootSentinel(),
      distribution: [],
      contributions: [{ epochPseudonym: 'psi.wire', deltaRMinor: 1_250_000n }],
      parameterSetVersion: SKYREY_TESTNET_PARAMETER_SET_VERSION_V3,
    });
    assert.equal(emit.ok, true);
    const redeem = validateRedeemVoucherPayload({
      version: 1,
      epoch: 1n,
      denominationMinor: voucher.denominationMinor,
      serialDigest: Buffer.from(voucher.serialDigest, 'hex'),
      signatureHex: voucher.signatureHex,
      recipient: 'wallet.recipient.w7',
    });
    assert.equal(redeem.ok, true);
    if (redeem.ok) {
      assert.equal(redeem.encoded.length, encodeRedeemVoucherPayload({
        version: 1,
        epoch: 1n,
        denominationMinor: voucher.denominationMinor,
        serialDigest: Buffer.from(voucher.serialDigest, 'hex'),
        signatureHex: voucher.signatureHex,
        recipient: 'wallet.recipient.w7',
      }).length);
    }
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