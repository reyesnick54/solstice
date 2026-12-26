import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  buildSimulationCustodianDirectory,
  jurisdictionCompulsionBelowThreshold,
  sealTestimonyAtPartner,
  splitTestimonyDataKey,
  SIMULATION_CUSTODIAN_SET_ID,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T2 — jurisdiction quorum', () => {
  it('T2 — single-jurisdiction compulsion holds fewer than threshold shares', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const directory = buildSimulationCustodianDirectory();
    const custodianIds = directory.map((c) => c.custodianId);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t2',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('t2', 'utf8')),
    });
    const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds,
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    for (const jurisdiction of new Set(directory.map((m) => m.jurisdiction))) {
      assert.ok(
        jurisdictionCompulsionBelowThreshold({
          directory,
          shares,
          jurisdiction,
        }),
      );
    }
  });
});