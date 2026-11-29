import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '../../../config/src/flags.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';

import { buildRefundAndReturnInstruction } from './refund-instruction.ts';
import { PRISM_INFRASTRUCTURE_RC_CAPABILITY } from './constants.ts';
import { PrismWithdrawalOrchestrator } from './withdrawal-orchestrator.ts';
import { evaluateSourceAwareRefund } from './source-aware-refund.ts';
import { playbookForIncident, PROVIDER_INCIDENT_PLAYBOOKS } from './provider-playbooks.ts';
import { runPrismInfrastructureSandboxE2e } from './e2e-scenario.ts';

const REPO_ROOT = join(import.meta.dirname, '../../../..');
const NOW = asUtcInstant('2026-11-29T06:00:00.000Z');

describe('PRISM infrastructure release candidate module', () => {
  it('remains simulation-only', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(LIVE_PAYMENTS_ENABLED, false);
    assert.equal(PRISM_INFRASTRUCTURE_RC_CAPABILITY.productionActivated, false);
    assert.equal(PRISM_INFRASTRUCTURE_RC_CAPABILITY.mayPostLedger, false);
  });

  it('rejects chain-reversal refund assumptions', () => {
    const built = buildRefundAndReturnInstruction({
      instructionId: 'r1',
      originalTransactionRef: 'tx1',
      refundOrReturnId: 'rf1',
      affectedParties: [{ partyId: 'c1', role: 'CUSTOMER' }],
      originalFundingSource: {
        sourceClass: 'FIAT_ACCOUNT',
        sourceRef: 'acct',
        nativeAssetInvolved: true,
      },
      eligibleRefundAmountMinor: 100n,
      currency: asCurrencyCode('USD'),
      refundReason: 'NATIVE_ASSET_CANCELLATION_PRE_FINALITY',
      requiredApprovals: [],
      settlementDependencies: [],
      applicableFeesMinor: 0n,
      evidenceReferences: [],
      idempotencyKey: 'idem1',
      createdAt: NOW,
    });
    assert.equal(built.ok, false);
  });

  it('covers provider incident playbooks', () => {
    assert.equal(PROVIDER_INCIDENT_PLAYBOOKS.length, 10);
    assert.equal(playbookForIncident('DUPLICATE_NOTIFICATION').atlasBridge, 'PAYMENT_RECOVERY');
  });

  it('preserves source-aware refund classification', () => {
    const built = buildRefundAndReturnInstruction({
      instructionId: 'r2',
      originalTransactionRef: 'tx2',
      refundOrReturnId: 'rf2',
      affectedParties: [{ partyId: 'c1', role: 'CUSTOMER' }],
      originalFundingSource: {
        sourceClass: 'NATIVE_SALE_PROCEEDS',
        sourceRef: 'sale',
        nativeAssetInvolved: true,
      },
      eligibleRefundAmountMinor: 500n,
      currency: asCurrencyCode('USD'),
      refundReason: 'MERCHANT_REFUND',
      requiredApprovals: [],
      settlementDependencies: [],
      applicableFeesMinor: 10n,
      evidenceReferences: [],
      idempotencyKey: 'idem2',
      createdAt: NOW,
    });
    assert.equal(built.ok, true);
    const outcome = evaluateSourceAwareRefund(built.instruction);
    assert.equal(outcome.nativeTokenQuantityReturn, null);
    assert.equal(outcome.preservesFundingClassification, true);
  });

  it('requires reservations for international withdrawal', () => {
    const orch = new PrismWithdrawalOrchestrator();
    const refused = orch.route({
      withdrawalId: 'w1',
      channel: 'INTERNATIONAL_BANK_PAYOUT',
      accountRef: 'a1',
      amountMinor: 100n,
      currency: asCurrencyCode('USD'),
      destinationRef: 'dest',
      reservationId: null,
      idempotencyKey: 'k1',
    });
    assert.equal(refused.accepted, false);
  });

  it('completes sandbox e2e qualification', async () => {
    const clock = new FrozenClock(NOW);
    const vault = new EvidenceVault(clock);
    void vault;
    const report = await runPrismInfrastructureSandboxE2e(REPO_ROOT);
    assert.equal(report.ok, true);
    assert.equal(report.duplicatePayoutPrevented, true);
    assert.equal(report.persistenceRoundTrip, true);
  });
});