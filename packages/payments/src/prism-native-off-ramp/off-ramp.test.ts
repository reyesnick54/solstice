import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { beneficiaryFingerprint } from './beneficiary-controls.ts';
import { PRISM_NATIVE_OFF_RAMP_CAPABILITY } from './constants.ts';
import { buildPayoutSettlementCapsule } from './settlement.ts';
import { SIM_OFF_RAMP_NOW } from './constants.ts';
import { freezeBeneficiary } from '../beneficiary.ts';
import { asBeneficiaryId, asScreeningRef } from '../ids.ts';
import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { asCustomerId } from '../../../domain/src/customer.ts';

describe('SFF3-025 PRISM native off-ramp package', () => {
  it('keeps simulation posture', () => {
    assert.equal(PRISM_NATIVE_OFF_RAMP_CAPABILITY.productionActive, false);
    assert.equal(PRISM_NATIVE_OFF_RAMP_CAPABILITY.mayBurnNativeAssetsOnSale, false);
    assert.equal(PRISM_NATIVE_OFF_RAMP_CAPABILITY.fixedRedemptionObligation, false);
  });

  it('detects beneficiary fingerprint change', () => {
    const ben = freezeBeneficiary({
      beneficiaryId: asBeneficiaryId('ben_test'),
      ownerId: asCustomerId('cust'),
      kind: 'PERSON',
      destinationCountry: 'US',
      currency: asCurrencyCode('USD'),
      legalName: 'Test',
      accountCoordinate: { scheme: 'ACH', coordinateRef: 'ref_a', displayHint: '****' },
      screeningStatus: 'CLEAR',
      screeningRef: asScreeningRef('scr'),
      status: 'ACTIVE',
      createdAt: SIM_OFF_RAMP_NOW,
    });
    const a = beneficiaryFingerprint(ben);
    const b = beneficiaryFingerprint(
      freezeBeneficiary({
        ...ben,
        accountCoordinate: { scheme: 'ACH', coordinateRef: 'ref_b', displayHint: '****' },
      }),
    );
    assert.notEqual(a, b);
  });

  it('builds Economic Settlement Capsule commitment', () => {
    const capsule = buildPayoutSettlementCapsule({
      withdrawalId: 'wdr_test',
      payoutMinor: 1000n,
      currency: asCurrencyCode('USD'),
      beneficiaryFingerprint: 'fp',
      now: SIM_OFF_RAMP_NOW,
    });
    assert.ok(capsule.commitmentId.length > 10);
  });
});