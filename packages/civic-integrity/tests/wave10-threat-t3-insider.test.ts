import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import { recoverTestimonyDataKeyFromShares, splitTestimonyDataKey } from '../src/testimony/index.ts';
import { buildSimulationCustodianDirectory } from '../src/testimony/simulation-custodians.ts';

describe('wave10-threat-t3-insider', () => {
  it('malicious insider with SunRey plus one custodian share stays below threshold', () => {
    const directory = buildSimulationCustodianDirectory();
    const dataKey = secureRandomBytes(32);
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: directory.map((c) => c.custodianId),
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