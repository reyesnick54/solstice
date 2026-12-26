import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  buildSimulationCustodianDirectory,
  recoverTestimonyDataKeyFromShares,
  sealTestimonyAtPartner,
  splitTestimonyDataKey,
  SIMULATION_CUSTODIAN_SET_ID,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T3 — malicious insider', () => {
  it('T3 — malicious insider (SunRey + one custodian) still below threshold', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const directory = buildSimulationCustodianDirectory();
    const custodianIds = directory.map((c) => c.custodianId);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t3',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('t3', 'utf8')),
    });
    const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds,
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    const insider = shares.filter(
      (s) => s.custodianId === 'cust_sim_sunrey' || s.custodianId === 'cust_sim_alpha',
    );
    assert.equal(insider.length, 2);
    assert.equal(recoverTestimonyDataKeyFromShares(insider).ok, false);
  });
});