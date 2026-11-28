import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addMs } from '../../../../config/src/clock.ts';
import { asIntentId } from '../../../../permissions/src/action-intent.ts';
import { AUTHORITY_TTL_MS, type AuthorityIssuer } from '../../../../permissions/src/execution-authority.ts';
import { SIM_LIABILITY_VERIFIED_AT } from './fixtures.ts';
import { createProgrammableDepositHarness } from './harness.ts';
import {
  SIM_APPROVED_BENEFICIARY,
  SIM_INSTITUTIONAL_LIABILITY_REF,
  SIM_PRIMARY_HOLDER_ID,
  SIM_PROGRAMMABLE_DEPOSIT_POLICY_VERSION,
  SIM_SECONDARY_HOLDER_ID,
  SIM_USD_LIABILITY_MINOR_UNITS,
  simInstitutionalLiabilityAccountRef,
} from './fixtures.ts';
import { refuseProgrammableDepositExchangeListing } from './exchange-guard.ts';
import { PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS } from './constants.ts';

function issueSimAuthority(
  issuer: AuthorityIssuer,
  actionType: string,
  accountId: string,
  intentId: string,
  now: string,
) {
  const issuedAt = now;
  const expiresAt = addMs(now as import('../../../../domain/src/time.ts').UtcInstant, AUTHORITY_TTL_MS);
  return issuer.issue({
    authorityId: `auth-${intentId}`,
    actionType,
    accountId,
    intentId,
    idempotencyKey: `idem-${intentId}`,
    amount: null,
    issuedAt,
    expiresAt,
  });
}

describe('ATLAS programmable deposit gateway', () => {
  it('refuses exchange listing for institutional deposit claims', async () => {
    const { gateway, authorityIssuer, fundingEvidence } = createProgrammableDepositHarness();
    const ref = simInstitutionalLiabilityAccountRef();
    const intentId = asIntentId('intent_pdc_listing');
    const authority = issueSimAuthority(
      authorityIssuer,
      PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.ISSUE_CLAIM,
      ref.accountId,
      intentId,
      SIM_LIABILITY_VERIFIED_AT,
    );
    const issued = await gateway.requestIssuance({
      institutionId: ref.institutionId,
      underlyingLiabilityRef: SIM_INSTITUTIONAL_LIABILITY_REF,
      currency: 'USD',
      nominalAmountMinorUnits: 1_000_000n,
      authorizedHolderId: SIM_PRIMARY_HOLDER_ID,
      issuanceAuthorizationRef: 'inst-auth-sim-001',
      policyVersion: SIM_PROGRAMMABLE_DEPOSIT_POLICY_VERSION,
      accountId: ref.accountId,
      fundingEvidence,
      complianceApproved: true,
      executionAuthority: authority,
      intentId,
      idempotencyKey: 'idem-issue-listing',
      correlationId: 'corr-listing',
    });
    assert.equal(issued.ok, true);
    if (issued.ok) {
      const listing = refuseProgrammableDepositExchangeListing(issued.value);
      assert.equal(listing.listable, false);
    }
  });

  it('rejects duplicate liability representation', async () => {
    const { gateway, authorityIssuer, fundingEvidence } = createProgrammableDepositHarness();
    const ref = simInstitutionalLiabilityAccountRef();
    const authority = issueSimAuthority(
      authorityIssuer,
      PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.ISSUE_CLAIM,
      ref.accountId,
      asIntentId('intent_dup_a'),
      SIM_LIABILITY_VERIFIED_AT,
    );
    const first = await gateway.requestIssuance({
      institutionId: ref.institutionId,
      underlyingLiabilityRef: SIM_INSTITUTIONAL_LIABILITY_REF,
      currency: 'USD',
      nominalAmountMinorUnits: SIM_USD_LIABILITY_MINOR_UNITS,
      authorizedHolderId: SIM_PRIMARY_HOLDER_ID,
      issuanceAuthorizationRef: 'inst-auth-sim-002',
      policyVersion: SIM_PROGRAMMABLE_DEPOSIT_POLICY_VERSION,
      accountId: ref.accountId,
      fundingEvidence,
      complianceApproved: true,
      executionAuthority: authority,
      intentId: asIntentId('intent_dup_a'),
      idempotencyKey: 'idem-dup-1',
      correlationId: 'corr-dup-1',
    });
    assert.equal(first.ok, true);
    const second = await gateway.requestIssuance({
      institutionId: ref.institutionId,
      underlyingLiabilityRef: SIM_INSTITUTIONAL_LIABILITY_REF,
      currency: 'USD',
      nominalAmountMinorUnits: 1_000n,
      authorizedHolderId: SIM_PRIMARY_HOLDER_ID,
      issuanceAuthorizationRef: 'inst-auth-sim-003',
      policyVersion: SIM_PROGRAMMABLE_DEPOSIT_POLICY_VERSION,
      accountId: ref.accountId,
      fundingEvidence,
      complianceApproved: true,
      executionAuthority: issueSimAuthority(
        authorityIssuer,
        PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.ISSUE_CLAIM,
        ref.accountId,
        asIntentId('intent_dup_b'),
        SIM_LIABILITY_VERIFIED_AT,
      ),
      intentId: asIntentId('intent_dup_b'),
      idempotencyKey: 'idem-dup-2',
      correlationId: 'corr-dup-2',
    });
    assert.equal(second.ok, false);
    if (!second.ok) {
      assert.ok(
        second.error.code === 'PDC_LIABILITY_DUPLICATE' || second.error.code === 'PDC_DUPLICATE_ISSUANCE_REQUEST',
      );
    }
  });
});

describe('SFF3-017 programmable deposit simulation', () => {
  it('runs USD 100k liability claim lifecycle end-to-end', async () => {
    const { gateway, authorityIssuer, fundingEvidence } = createProgrammableDepositHarness();
    const ref = simInstitutionalLiabilityAccountRef();
    const issueIntent = asIntentId('intent_pdc_sim_issue');
    const issued = await gateway.requestIssuance({
      institutionId: ref.institutionId,
      underlyingLiabilityRef: SIM_INSTITUTIONAL_LIABILITY_REF,
      currency: 'USD',
      nominalAmountMinorUnits: SIM_USD_LIABILITY_MINOR_UNITS,
      authorizedHolderId: SIM_PRIMARY_HOLDER_ID,
      issuanceAuthorizationRef: 'inst-auth-sim-100k',
      policyVersion: SIM_PROGRAMMABLE_DEPOSIT_POLICY_VERSION,
      accountId: ref.accountId,
      fundingEvidence,
      complianceApproved: true,
      executionAuthority: issueSimAuthority(
        authorityIssuer,
        PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.ISSUE_CLAIM,
        ref.accountId,
        issueIntent,
        SIM_LIABILITY_VERIFIED_AT,
      ),
      intentId: issueIntent,
      idempotencyKey: 'idem-sim-100k',
      correlationId: 'corr-sim-100k',
    });
    assert.equal(issued.ok, true);
    if (!issued.ok) {
      return;
    }
    assert.equal(issued.value.classification, 'INSTITUTIONAL_DEPOSIT_CLAIM');
    assert.equal(issued.value.outstandingAmountMinorUnits, SIM_USD_LIABILITY_MINOR_UNITS);
    assert.ok(issued.value.chainCommitmentRef);

    const transferAmount = 2_500_000n;
    const transfer = gateway.transferClaim({
      claimId: issued.value.claimId,
      toHolderId: SIM_SECONDARY_HOLDER_ID,
      amountMinorUnits: transferAmount,
      executionAuthority: issueSimAuthority(
        authorityIssuer,
        PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.TRANSFER_CLAIM,
        ref.accountId,
        asIntentId('intent_pdc_sim_xfer'),
        SIM_LIABILITY_VERIFIED_AT,
      ),
      accountId: ref.accountId,
      intentId: asIntentId('intent_pdc_sim_xfer'),
      correlationId: 'corr-sim-xfer',
    });
    assert.equal(transfer.ok, true);

    const scheduled = gateway.scheduleConditionalPaymentForClaim({
      claim: gateway.store().get(issued.value.claimId)!,
      scheduleId: 'sched-001',
      executeAtUtc: '2026-11-29T15:00:00.000Z',
      beneficiaryRef: SIM_APPROVED_BENEFICIARY,
      amountMinorUnits: 50_000n,
      allowedBeneficiaries: Object.freeze([SIM_APPROVED_BENEFICIARY]),
      deliveryPredicateRef: 'predicate:delivery-confirmed',
      correlationId: 'corr-sim-conditional',
    });
    assert.equal(scheduled.ok, true);

    const redeemAmount = 1_000_000n;
    const redeemReq = gateway.requestRedemption({
      claimId: issued.value.claimId,
      amountMinorUnits: redeemAmount,
      correlationId: 'corr-sim-redeem-req',
    });
    assert.equal(redeemReq.ok, true);

    const redeemed = gateway.confirmIssuerRedemption({
      claimId: issued.value.claimId,
      amountMinorUnits: redeemAmount,
      executionAuthority: issueSimAuthority(
        authorityIssuer,
        PROGRAMMABLE_DEPOSIT_AUTHORITY_ACTIONS.REDEEM_CLAIM,
        ref.accountId,
        asIntentId('intent_pdc_sim_redeem'),
        SIM_LIABILITY_VERIFIED_AT,
      ),
      accountId: ref.accountId,
      intentId: asIntentId('intent_pdc_sim_redeem'),
      correlationId: 'corr-sim-redeem',
    });
    assert.equal(redeemed.ok, true);
    if (redeemed.ok) {
      assert.equal(redeemed.value.certificate.operation, 'REDEEM');
    }

    const remaining =
      (gateway.store().get(issued.value.claimId)?.outstandingAmountMinorUnits ?? 0n) +
      (gateway.store()
        .listByInstitution(ref.institutionId)
        .filter((row) => row.claimId.includes(':xfer:'))
        .reduce((acc, row) => acc + row.outstandingAmountMinorUnits, 0n) ?? 0n);

    const authoritative = SIM_USD_LIABILITY_MINOR_UNITS - redeemAmount;
    const reconciliation = gateway.reconcile({
      institutionId: ref.institutionId,
      currency: 'USD',
      authoritativeOutstandingMinorUnits: authoritative,
      correlationId: 'corr-sim-reconcile',
    });
    assert.equal(reconciliation.ok, true);
    if (reconciliation.ok) {
      assert.equal(reconciliation.value.claimLedgerOutstandingMinorUnits, remaining);
    }
  });
});