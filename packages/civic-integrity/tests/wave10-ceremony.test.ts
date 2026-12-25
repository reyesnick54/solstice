import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  activateTestimonyCustodianSet,
  buildSimulationCustodianDirectory,
  custodianSetMemberFromSimulation,
  renewedTestimonyCustodianShares,
  SIMULATION_CUSTODIAN_SET_ID,
  splitTestimonyDataKey,
  testimonyCustodianSetRotationDue,
  verifyRenewedSharesPreserveDataKey,
} from '../src/testimony/index.ts';

describe('P10.5 testimony custodian ceremony and rotation', () => {
  it('activates the simulation custodian set with jurisdiction posture', () => {
    const directory = buildSimulationCustodianDirectory();
    const members = directory.map(custodianSetMemberFromSimulation);
    const outcome = activateTestimonyCustodianSet({
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      version: 1,
      activatedAtUtc: '2026-01-01T00:00:00.000Z',
      members,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) {
      return;
    }
    assert.match(outcome.activation.setDigest, /^[0-9a-f]{64}$/);
    assert.equal(outcome.activation.purpose, `cip.testimony.custodian_set.activate:${SIMULATION_CUSTODIAN_SET_ID}:v1`);
  });

  it('rejects when one jurisdiction would meet threshold compulsion', () => {
    const directory = buildSimulationCustodianDirectory();
    const members = directory.map((row, index) =>
      custodianSetMemberFromSimulation(
        index < 3 ? { ...row, jurisdiction: 'XX' } : row,
      ),
    );
    const outcome = activateTestimonyCustodianSet({
      custodianSetId: 'cip.testimony.custodian_set.bad.v1',
      version: 1,
      activatedAtUtc: '2026-01-01T00:00:00.000Z',
      members,
    });
    assert.equal(outcome.ok, false);
    if (outcome.ok) {
      return;
    }
    assert.equal(outcome.code, 'JURISDICTION_THRESHOLD');
  });

  it('flags custodian set rotation when default max age elapses', () => {
    assert.equal(
      testimonyCustodianSetRotationDue({
        activatedAtUtc: '2025-01-01T00:00:00.000Z',
        nowUtc: '2026-02-01T00:00:00.000Z',
      }),
      true,
    );
    assert.equal(
      testimonyCustodianSetRotationDue({
        activatedAtUtc: '2026-01-01T00:00:00.000Z',
        nowUtc: '2026-06-01T00:00:00.000Z',
      }),
      false,
    );
  });

  it('proactively renews shares without changing data key commitment', () => {
    const dataKey = new Uint8Array(32);
    for (let i = 0; i < dataKey.length; i += 1) {
      dataKey[i] = (i + 5) & 0xff;
    }
    const { keyCommitmentDigest, shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: ['c1', 'c2', 'c3', 'c4', 'c5'],
      setVersion: 1,
      randomBytes: {
        randomBytes: (n) => {
          const b = new Uint8Array(n);
          for (let i = 0; i < n; i += 1) {
            b[i] = (i + 2) & 0xff;
          }
          return b;
        },
      },
    });
    let counter = 0;
    const renewed = renewedTestimonyCustodianShares({
      shares,
      setVersion: 2,
      keyCommitmentDigest,
      randomCoefficient: (n) => {
        counter += 1;
        return Uint8Array.from({ length: n }, () => (counter * 3) & 0xff);
      },
    });
    assert.equal(renewed.length, 5);
    assert.ok(
      verifyRenewedSharesPreserveDataKey({ renewedShares: renewed, keyCommitmentDigest }),
    );
  });
});