import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import { createInMemoryReyBeamDedupStore } from '../durable/dedup.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectKey } from '../ids.ts';
import {
  doubleSpendBlocked,
  ledgerConservationHolds,
  perDeviceCapHeld,
  REYBEAM_DEFAULT_PER_DEVICE_TRANSFER_CAP_MINOR,
} from './monetary-safety.ts';

const NOW = asUtcInstant('2026-12-18T08:00:00.000Z');

describe('ReyBeam Wave 5 monetary safety probes', () => {
  it('holds when transfer amount is within the per-device cap', () => {
    assert.equal(
      perDeviceCapHeld({
        cap_minor_units: REYBEAM_DEFAULT_PER_DEVICE_TRANSFER_CAP_MINOR,
        transfer_minor_units: 25_00n,
      }),
      true,
    );
  });

  it('fails when transfer amount exceeds the per-device cap', () => {
    assert.equal(
      perDeviceCapHeld({
        cap_minor_units: 100n,
        transfer_minor_units: 101n,
      }),
      false,
    );
  });

  it('requires debited and credited ledger totals to match', () => {
    assert.equal(
      ledgerConservationHolds({
        total_debited_minor: 500n,
        total_credited_minor: 500n,
      }),
      true,
    );
    assert.equal(
      ledgerConservationHolds({
        total_debited_minor: 500n,
        total_credited_minor: 499n,
      }),
      false,
    );
  });

  it('blocks a replay after a spend tombstone is recorded', () => {
    const store = createInMemoryReyBeamDedupStore();
    const identity = Object.freeze({
      object_key: asReyBeamObjectKey('origin:alice|obj:offline-1'),
      envelope_digest: asReyBeamEnvelopeDigest('a'.repeat(64)),
    });
    assert.equal(
      doubleSpendBlocked({
        store,
        identity,
        now: NOW,
      }),
      true,
    );
  });
});