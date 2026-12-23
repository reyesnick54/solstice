import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  VoucherAuthority,
  VoucherKeyDirectory,
  decomposeShare,
  finalizeVoucher,
  requestVoucher,
  voucherDenominations,
  type SkyReyVoucherParameterSet,
} from '../src/privacy/vouchers.ts';

/** Small denomination range keeps key generation fast in CI. */
export const TEST_VOUCHER_PARAMS: SkyReyVoucherParameterSet = Object.freeze({
  parameterSetId: 'skyrey.privacy.vouchers.test.fixture',
  minExponent: 10,
  maxExponent: 13,
  expiryEpochs: 2,
});

describe('P7.5 blind reward vouchers (issuance)', async () => {
  it('decomposes a share into the fewest standard denominations and carries the remainder', () => {
    const { denominations, remainderMinor } = decomposeShare(30_000n, TEST_VOUCHER_PARAMS);
    assert.deepEqual(voucherDenominations(TEST_VOUCHER_PARAMS), [8192n, 4096n, 2048n, 1024n]);
    assert.equal(denominations.reduce((a, d) => a + d, 0n) + remainderMinor, 30_000n);
    assert.ok(remainderMinor < 1024n);
    assert.deepEqual(denominations, [8192n, 8192n, 8192n, 4096n, 1024n]);
  });

  const directory = new VoucherKeyDirectory();
  const authority = new VoucherAuthority(directory, TEST_VOUCHER_PARAMS);
  await authority.openEpoch('epoch:v:1');
  await authority.openEpoch('epoch:v:2');

  async function blindRequests(epochId: string, denominations: readonly bigint[]) {
    const pending = [];
    for (const d of denominations) {
      pending.push(await requestVoucher({ publicKey: await authority.publicKey(epochId, d), epochId, denominationMinor: d, serial: randomBytes(32) }));
    }
    return pending;
  }

  it('signs exactly the share, refuses over-requests and a second issuance', async () => {
    const plan = decomposeShare(5_000n, TEST_VOUCHER_PARAMS);
    const pending = await blindRequests('epoch:v:1', plan.denominations);
    const over = await authority.issue({
      epochId: 'epoch:v:1',
      epochPseudonym: 'psi.over',
      shareMinor: 5_000n,
      requests: [...pending.map((p) => ({ denominationMinor: p.denominationMinor, blindedMsg: p.blindedMsg })), { denominationMinor: 1024n, blindedMsg: pending[0]!.blindedMsg }],
    });
    assert.deepEqual(over, { ok: false, code: 'DENOMINATIONS_DO_NOT_MATCH_SHARE' });
    const ok = await authority.issue({ epochId: 'epoch:v:1', epochPseudonym: 'psi.ok', shareMinor: 5_000n, requests: pending.map((p) => ({ denominationMinor: p.denominationMinor, blindedMsg: p.blindedMsg })) });
    assert.ok(ok.ok);
    if (!ok.ok) return;
    assert.equal(ok.remainderMinor, plan.remainderMinor);
    const again = await authority.issue({ epochId: 'epoch:v:1', epochPseudonym: 'psi.ok', shareMinor: 5_000n, requests: [] });
    assert.deepEqual(again, { ok: false, code: 'ALREADY_ISSUED' });
    const vouchers = await Promise.all(
      pending.map(async (p, i) => finalizeVoucher({ publicKey: await authority.publicKey('epoch:v:1', p.denominationMinor), pending: p, blindSignature: ok.blindSignatures[i]! })),
    );
    assert.equal(vouchers.reduce((a, v) => a + v.denominationMinor, 0n), 5_000n - plan.remainderMinor);
  });

  it('the authority transcript holds blinded messages only, never a finalized voucher', async () => {
    const pending = await blindRequests('epoch:v:2', [2048n, 1024n]);
    const ok = await authority.issue({ epochId: 'epoch:v:2', epochPseudonym: 'psi.t', shareMinor: 3072n, requests: pending.map((p) => ({ denominationMinor: p.denominationMinor, blindedMsg: p.blindedMsg })) });
    assert.ok(ok.ok);
    if (!ok.ok) return;
    const vouchers = await Promise.all(pending.map(async (p, i) => finalizeVoucher({ publicKey: await authority.publicKey('epoch:v:2', p.denominationMinor), pending: p, blindSignature: ok.blindSignatures[i]! })));
    const transcript = JSON.stringify(authority.transcript);
    for (const v of vouchers) {
      assert.ok(!transcript.includes(v.preparedHex));
      assert.ok(!transcript.includes(v.signatureHex));
    }
  });
});
