import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  buildSimulationCustodianDirectory,
  buildSimulationCustodianSetV1,
  jurisdictionCompulsionBelowThreshold,
  splitTestimonyDataKey,
} from '../src/testimony/index.ts';

describe('wave10-threat-t2-jurisdiction-quorum', () => {
  it('no single jurisdiction holds a Shamir threshold of shares', () => {
    const directory = buildSimulationCustodianDirectory();
    const jurisdictions = new Set(directory.map((c) => c.jurisdiction));
    assert.ok(jurisdictions.size >= 3);
    const set = buildSimulationCustodianSetV1(1);
    assert.equal(set.threshold, 3);
    const dataKey = secureRandomBytes(32);
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: directory.map((c) => c.custodianId),
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    for (const jurisdiction of jurisdictions) {
      assert.ok(
        jurisdictionCompulsionBelowThreshold({ directory, shares, jurisdiction }),
        `jurisdiction ${jurisdiction} must hold fewer than threshold shares`,
      );
    }
  });
});