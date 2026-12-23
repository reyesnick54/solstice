import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  InMemorySpentSerialStore,
  VoucherAuthority,
  VoucherKeyDirectory,
  finalizeVoucher,
  redeemVoucher,
  requestVoucher,
  type SkyReyVoucherParameterSet,
} from '../src/privacy/vouchers.ts';

const PARAMS: SkyReyVoucherParameterSet = Object.freeze({ parameterSetId: 'skyrey.privacy.vouchers.test.redeem', minExponent: 10, maxExponent: 11, expiryEpochs: 2 });
const epochIndex = (epochId: string) => Number(epochId.split(':').pop());

describe('P7.6 voucher redemption (off chain; on-chain op not built yet)', async () => {
  const directory = new VoucherKeyDirectory();
  const authority = new VoucherAuthority(directory, PARAMS);
  await authority.openEpoch('epoch:r:1');
  const pk = await authority.publicKey('epoch:r:1', 2048n);
  const pending = await requestVoucher({ publicKey: pk, epochId: 'epoch:r:1', denominationMinor: 2048n, serial: randomBytes(32) });
  const issued = await authority.issue({ epochId: 'epoch:r:1', epochPseudonym: 'psi.r', shareMinor: 2048n, requests: [{ denominationMinor: 2048n, blindedMsg: pending.blindedMsg }] });
  assert.ok(issued.ok);
  const voucher = await finalizeVoucher({ publicKey: pk, pending, blindSignature: issued.ok ? issued.blindSignatures[0]! : new Uint8Array() });

  it('redeems once to any recipient and rejects a double spend', async () => {
    const spent = new InMemorySpentSerialStore();
    const first = await redeemVoucher({ voucher, recipient: 'sunrey1recipient', directory, spent, currentEpochIndex: 2, epochIndex, params: PARAMS });
    assert.ok(first.ok);
    if (first.ok) assert.equal(first.creditedMinor, 2048n);
    const second = await redeemVoucher({ voucher, recipient: 'sunrey1other', directory, spent, currentEpochIndex: 2, epochIndex, params: PARAMS });
    assert.deepEqual(second, { ok: false, code: 'VOUCHER_ALREADY_SPENT' });
  });

  it('rejects a changed denomination, a forged signature and an expired voucher', async () => {
    const spent = new InMemorySpentSerialStore();
    assert.deepEqual(await redeemVoucher({ voucher: { ...voucher, denominationMinor: 1024n }, recipient: 'x', directory, spent, currentEpochIndex: 1, epochIndex, params: PARAMS }), { ok: false, code: 'VOUCHER_MALFORMED' });
    const sig = Buffer.from(voucher.signatureHex, 'hex');
    sig[0] = sig[0]! ^ 1;
    assert.deepEqual(await redeemVoucher({ voucher: { ...voucher, signatureHex: sig.toString('hex') }, recipient: 'x', directory, spent, currentEpochIndex: 1, epochIndex, params: PARAMS }), { ok: false, code: 'VOUCHER_SIGNATURE_INVALID' });
    assert.deepEqual(await redeemVoucher({ voucher, recipient: 'x', directory, spent, currentEpochIndex: 4, epochIndex, params: PARAMS }), { ok: false, code: 'VOUCHER_EXPIRED' });
  });

  it('a voucher carries no epoch pseudonym', () => {
    assert.ok(!JSON.stringify(voucher, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)).includes('psi.r'));
  });
});
