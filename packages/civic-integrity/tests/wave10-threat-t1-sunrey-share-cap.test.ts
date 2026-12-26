import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  buildSimulationCustodianDirectory,
  operatorCompulsionCannotReconstructDataKey,
  recoverTestimonyDataKeyFromShares,
  splitTestimonyDataKey,
} from '../src/testimony/index.ts';

describe('wave10-threat-t1-sunrey-share-cap', () => {
  it('SunRey holds at most one custodian share and cannot reconstruct the data key alone', () => {
    const directory = buildSimulationCustodianDirectory();
    const sunrey = directory.filter((c) => c.operatorKind === 'SUNREY');
    assert.equal(sunrey.length, 1);
    const dataKey = secureRandomBytes(32);
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: directory.map((c) => c.custodianId),
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    assert.ok(operatorCompulsionCannotReconstructDataKey({ directory, shares }));
    const onlySunrey = shares.filter((s) => s.custodianId === 'cust_sim_sunrey');
    assert.equal(onlySunrey.length, 1);
    assert.equal(recoverTestimonyDataKeyFromShares(onlySunrey).ok, false);
  });
});