import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asAccountId, asCustomerId, asUtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';
import { asIntentId } from '@solstice/permissions';

import { activateCustomer, createTestRuntime, openIntent, NOW } from '../../../services/accounts/src/test-helpers.ts';
import { PRODUCT_DEMAND_USD_GB, SOLSTICE_UK } from '../../../services/accounts/src/catalog.ts';
import { ACTION_TYPES } from '@solstice/permissions';
import type { SimulationRuntime } from '../../../services/accounts/src/runtime.ts';

import { createImmutableApplicationObject } from '../src/application/application-object.ts';
import { asReyBeamEnvelopeDigest, asReyBeamObjectId, asReyBeamObjectKey } from '../src/ids.ts';
import {
  REYBEAM_MAX_BEAMS_PER_SYNC_WINDOW,
  REYBEAM_OFFLINE_POLICY_REASON_CODES,
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  REYBEAM_PER_DEVICE_TRANSFER_CAP_MINOR,
  withReyBeamOfflinePolicyFacts,
  type ReyBeamOfflineTransferPolicyObservation,
} from '../src/index.ts';
import { materializeOfflineTransferSettlementIntent } from '../src/settlement/offline-transfer.ts';

const CAP = REYBEAM_PER_DEVICE_TRANSFER_CAP_MINOR;
const DIGEST = asReyBeamEnvelopeDigest(
  'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
);
const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');

function fundAccount(runtime: SimulationRuntime, accountId: string, minor: bigint) {
  const result = runtime.money.deposit({
    id: asIntentId(`fund_${accountId}`),
    actionType: ACTION_TYPES.POST_DEPOSIT,
    idempotencyKey: `fund_${accountId}`,
    actorId: 'operator_1',
    requestedAt: NOW,
    purpose: 'CUSTOMER_FUNDING',
    payload: {
      accountId: asAccountId(accountId),
      amount: Money.fromMinorUnits(minor, 'USD'),
    },
  });
  assert.equal(result.outcome, 'POSTED');
}

function openBoundaryAccounts(runtime: SimulationRuntime) {
  activateCustomer(runtime, 'cust_reybeam_policy_boundary');
  runtime.accountsService.open(
    openIntent({ id: 'open_sender_boundary', accountId: 'acct_sender_boundary', ownerId: 'cust_reybeam_policy_boundary' }),
  );
  runtime.accountsService.open(
    openIntent({
      id: 'open_recipient_boundary',
      accountId: 'acct_recipient_boundary',
      ownerId: 'cust_reybeam_policy_boundary',
    }),
  );
  fundAccount(runtime, 'acct_sender_boundary', 500_000n);
}

function activeObservation(
  overrides: Partial<ReyBeamOfflineTransferPolicyObservation> = {},
): ReyBeamOfflineTransferPolicyObservation {
  return Object.freeze({
    device_id: 'dev_boundary_1',
    device_spend_minor_before: 0n,
    beams_in_sync_window: 0,
    delegation_status: 'ACTIVE',
    ...overrides,
  });
}

function baseKernelFacts(runtime: SimulationRuntime, actorId: string, amount: Money) {
  const customer = runtime.customers.get(asCustomerId('cust_reybeam_policy_boundary'));
  if (!customer) {
    throw new Error('missing customer');
  }
  return Object.freeze({
    actor: Object.freeze({
      id: actorId,
      capabilities: Object.freeze([REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE]),
    }),
    customer,
    identity: runtime.identity.service.identityFactsFor(actorId),
    jurisdiction: customer.jurisdiction,
    product: PRODUCT_DEMAND_USD_GB,
    legalEntity: SOLSTICE_UK,
    amount,
    sourceAccount: runtime.accounts.get(asAccountId('acct_sender_boundary')),
  });
}

function submitSettlement(
  runtime: SimulationRuntime,
  amountMinor: bigint,
  observation: ReyBeamOfflineTransferPolicyObservation,
  objectSuffix: string,
) {
  const amount = Money.fromMinorUnits(amountMinor, 'USD');
  const actorId = 'operator_1';
  const facts = withReyBeamOfflinePolicyFacts(
    baseKernelFacts(runtime, actorId, amount) as Record<string, unknown>,
    amount,
    observation,
  );
  const object = createImmutableApplicationObject({
    object_id: asReyBeamObjectId(`obj_boundary_${objectSuffix}`),
    object_key: asReyBeamObjectKey(`key:boundary:${objectSuffix}`),
    envelope_digest: DIGEST,
    economic_terms: Object.freeze({ transfer: amount, memo: `boundary ${objectSuffix}` }),
    recipient_authority: Object.freeze({
      recipient_ref: 'hin:bob.offline.v0',
      authority_digest: 'auth_digest_boundary',
    }),
    lifetime_deadline: DEADLINE,
  });
  const intent = materializeOfflineTransferSettlementIntent(object, {
    actorId,
    senderAccountId: 'acct_sender_boundary',
    recipientAccountId: 'acct_recipient_boundary',
    requestedAt: NOW,
    idempotencyKey: `reybeam:boundary:${objectSuffix}`,
  });
  const decision = runtime.kernel.submit(
    {
      id: asIntentId(intent.id),
      actionType: intent.actionType,
      payload: Object.freeze({
        ...intent.payload,
        accountId: asAccountId(intent.payload.sender_account_id),
      }),
      idempotencyKey: intent.idempotencyKey,
      actorId: intent.actorId,
      requestedAt: intent.requestedAt,
      purpose: intent.purpose,
    },
    facts as never,
  );
  return Object.freeze({ decision, intent });
}

function assertKernelPolicyRefusal(
  decision: ReturnType<typeof submitSettlement>['decision'],
  expectedReason: string,
): void {
  assert.notEqual(decision.status, 'ALLOW', `expected Kernel refusal, got ${decision.status}`);
  assert.equal(decision.executionAuthority, null);
  assert.ok(decision.policySnapshot);
  const policySnapshot = decision.policySnapshot;
  assert.equal(policySnapshot.decision, 'BLOCK');
  assert.equal(
    policySnapshot.reasonCodes.includes(expectedReason),
    true,
    `expected ${expectedReason} in ${policySnapshot.reasonCodes.join(',')}`,
  );
  const compliance = decision.proofs.find((row) => row.proof === 'COMPLIANCE');
  assert.ok(compliance);
  assert.notEqual(compliance.status, 'ALLOW');
}

describe('ReyBeam offline transfer policy boundaries (Kernel / jurisdiction pack)', () => {
  it('allows a transfer exactly at the per-device cap', () => {
    const runtime = createTestRuntime();
    openBoundaryAccounts(runtime);

    const { decision } = submitSettlement(runtime, CAP, activeObservation(), 'at_cap');
    assert.equal(decision.status, 'ALLOW');
    assert.ok(decision.executionAuthority);
    assert.ok(decision.policySnapshot);
    assert.equal(decision.policySnapshot.decision, 'ALLOW');
  });

  it('refuses one minor unit above the per-device cap (off-by-one)', () => {
    const runtime = createTestRuntime();
    openBoundaryAccounts(runtime);

    const { decision } = submitSettlement(runtime, CAP + 1n, activeObservation(), 'over_cap');
    assertKernelPolicyRefusal(decision, REYBEAM_OFFLINE_POLICY_REASON_CODES.DEVICE_CAP);
  });

  it('refuses cap evasion via many sub-cap beams that aggregate over the device cap', () => {
    const runtime = createTestRuntime();
    openBoundaryAccounts(runtime);

    const subCap = 40_000n;
    assert.ok(subCap * 3n > CAP);
    const { decision } = submitSettlement(
      runtime,
      subCap,
      activeObservation({ device_spend_minor_before: CAP - subCap + 1n }),
      'evasion',
    );
    assertKernelPolicyRefusal(decision, REYBEAM_OFFLINE_POLICY_REASON_CODES.DEVICE_CAP);
  });

  it('refuses when the sync-window beam count limit is exceeded', () => {
    const runtime = createTestRuntime();
    openBoundaryAccounts(runtime);

    const { decision } = submitSettlement(
      runtime,
      100n,
      activeObservation({ beams_in_sync_window: REYBEAM_MAX_BEAMS_PER_SYNC_WINDOW }),
      'sync_window',
    );
    assertKernelPolicyRefusal(decision, REYBEAM_OFFLINE_POLICY_REASON_CODES.SYNC_WINDOW);
  });

  it('refuses expired offline spending delegation', () => {
    const runtime = createTestRuntime();
    openBoundaryAccounts(runtime);

    const { decision } = submitSettlement(
      runtime,
      100n,
      activeObservation({ delegation_status: 'EXPIRED' }),
      'delegation_expired',
    );
    assertKernelPolicyRefusal(decision, REYBEAM_OFFLINE_POLICY_REASON_CODES.DELEGATION);
  });

  it('refuses revoked offline spending delegation', () => {
    const runtime = createTestRuntime();
    openBoundaryAccounts(runtime);

    const { decision } = submitSettlement(
      runtime,
      100n,
      activeObservation({ delegation_status: 'REVOKED' }),
      'delegation_revoked',
    );
    assertKernelPolicyRefusal(decision, REYBEAM_OFFLINE_POLICY_REASON_CODES.DELEGATION);
  });

  it('default-denies an unconfigured corridor (simulation not enabled)', () => {
    const runtime = createTestRuntime();
    openBoundaryAccounts(runtime);

    const { decision } = submitSettlement(
      runtime,
      100n,
      activeObservation({
        corridor_id: 'corridor_UNCONFIGURED_SIM',
        corridor_simulation_enabled: false,
      }),
      'corridor_disabled',
    );
    assertKernelPolicyRefusal(decision, REYBEAM_OFFLINE_POLICY_REASON_CODES.CORRIDOR);
  });
});