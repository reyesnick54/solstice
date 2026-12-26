import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  buildSimulationCustodianDirectory,
  operatorCompulsionCannotReconstructDataKey,
  recoverTestimonyDataKeyFromShares,
  sealTestimonyAtPartner,
  splitTestimonyDataKey,
  SIMULATION_CUSTODIAN_SET_ID,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T1 — SunRey share cap', () => {
  it('T1 — SunRey compulsion: one operator share cannot reconstruct data key', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const directory = buildSimulationCustodianDirectory();
    const custodianIds = directory.map((c) => c.custodianId);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t1',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('t1', 'utf8')),
    });
    const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds,
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    assert.ok(operatorCompulsionCannotReconstructDataKey({ directory, shares }));
    const sunreyShare = shares.filter((s) => s.custodianId === 'cust_sim_sunrey');
    assert.equal(sunreyShare.length, 1);
    assert.equal(recoverTestimonyDataKeyFromShares(sunreyShare).ok, false);
  });
});