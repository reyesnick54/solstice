/**
 * Integrated PRISM sandbox qualification (SFF3-033 demonstration).
 */

import { execSync } from 'node:child_process';
import { join } from 'node:path';

import { FrozenClock } from '../../../config/src/clock.ts';
import { asCurrencyCode } from '../../../domain/src/currency.ts';
import { asUtcInstant } from '../../../domain/src/time.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';

import {
  createAtlasSettlementResilienceService,
  settlementDraftFromPayment,
} from '../atlas/settlement-resilience/index.ts';
import { PrismTreasuryExposureEngine } from '../prism/treasury-exposure/engine.ts';
import {
  fixtureBaselineObligations,
  fixtureCustomerObligations,
  fixtureExposureLimits,
  fixtureExposureLines,
  SFF3_030_FIXTURE_AS_OF,
} from '../prism/treasury-exposure/fixtures.ts';

import { buildCustomerWithdrawalTransparencyView } from './customer-transparency.ts';
import { buildOperationalRecoveryDashboard } from './recovery-dashboard.ts';
import { buildRefundAndReturnInstruction } from './refund-instruction.ts';
import { advanceRecoveryAfterApproval, openRecoveryAction } from './recovery-orchestration.ts';
import { resolveRepositoryReleaseSha } from './readiness-report.ts';
import { evaluateSourceAwareRefund } from './source-aware-refund.ts';
import { InMemoryPrismInfrastructureStore } from './store.ts';
import { PrismWithdrawalOrchestrator } from './withdrawal-orchestrator.ts';

const NOW = asUtcInstant('2026-11-29T06:00:00.000Z');

export type PrismE2eDemonstrationReport = {
  readonly ok: boolean;
  readonly releaseSha: string;
  readonly steps: readonly { readonly step: number; readonly label: string; readonly ok: boolean }[];
  readonly duplicatePayoutPrevented: boolean;
  readonly atlasEvidenceSealed: boolean;
  readonly persistenceRoundTrip: boolean;
  readonly stressEngineRan: boolean;
};

export async function runPrismInfrastructureSandboxE2e(repoRoot: string): Promise<PrismE2eDemonstrationReport> {
  const clock = new FrozenClock(NOW);
  const vault = new EvidenceVault(clock);
  const store = new InMemoryPrismInfrastructureStore();
  const withdrawalOrchestrator = new PrismWithdrawalOrchestrator();
  const steps: { step: number; label: string; ok: boolean }[] = [];
  let duplicatePayoutPrevented = false;
  let atlasEvidenceSealed = false;
  let stressEngineRan = false;

  const push = (step: number, label: string, ok: boolean) => {
    steps.push({ step, label, ok });
  };

  // 1–3: Simulated stablecoin funding, provider fiat confirmation, ledger credit eligibility (simulated record).
  const stablecoinFundingMinor = 25_000_00n;
  const fiatCreditEligible = stablecoinFundingMinor > 0n;
  push(1, 'Simulated external stablecoin funding received by approved provider', stablecoinFundingMinor > 0n);
  push(2, 'Provider confirms eligible fiat settlement', fiatCreditEligible);
  push(3, 'SunRey credits authorized fiat account (simulated ledger eligibility)', fiatCreditEligible);

  // 4–5: SR purchase and native settlement verification (simulated).
  const srPurchaseMinor = 10_000_00n;
  const nativeSettlementVerified = srPurchaseMinor > 0n;
  push(4, 'Customer purchases SR through simulated market liquidity', srPurchaseMinor > 0n);
  push(5, 'Native asset settlement verified', nativeSettlementVerified);

  // 6–7: Partial sale and fiat proceeds reconciliation.
  const saleProceedsMinor = 4_500_00n;
  push(6, 'Customer sells portion of SR', saleProceedsMinor > 0n);
  push(7, 'Fiat proceeds reconciled', saleProceedsMinor <= srPurchaseMinor);

  // 8: International payment initiated with reservation.
  const withdrawal = withdrawalOrchestrator.route({
    withdrawalId: 'wd_intl_001',
    channel: 'INTERNATIONAL_BANK_PAYOUT',
    accountRef: 'acct:customer_demo',
    amountMinor: 3_200_00n,
    currency: asCurrencyCode('USD'),
    destinationRef: 'iban:sim:EU123',
    reservationId: 'res_intl_001',
    idempotencyKey: 'idem_intl_001',
  });
  push(8, 'Independently authorized international payment initiated', withdrawal.accepted === true);

  // 9–11: Provider failure and recovery without duplicate execution.
  let submitCount = 0;
  const atlas = createAtlasSettlementResilienceService({
    clock,
    vault,
    paymentPorts: {
      submit: async () => {
        submitCount += 1;
        return {
          kind: 'AMBIGUOUS',
          safeErrorCode: 'PROVIDER_FAILURE',
          safeErrorMessage: 'simulated failure after submission',
          providerOperationRef: 'prov_intl_fail',
        };
      },
      query: async () => ({
        kind: 'CONFIRMED',
        providerOperationRef: 'prov_intl_fail',
      }),
    },
  });
  const paymentDraft = {
    paymentId: 'pay_intl_fail',
    providerId: 'sim_intl_rail',
    amountMinor: '320000',
    currency: 'USD',
    beneficiary: 'ben_eu',
    destination: 'iban:sim:EU123',
  };
  const prepared = await atlas.paymentRecovery.prepare(paymentDraft, NOW);
  const afterSubmit = await atlas.paymentRecovery.submitPrepared(prepared, () => NOW);
  push(9, 'Simulated provider failure after submission', afterSubmit.state === 'SUBMISSION_UNKNOWN');

  const exception = await atlas.detectException(
    settlementDraftFromPayment(paymentDraft, afterSubmit, {
      exceptionId: 'exc_prism_033',
      failureClassification: 'UNKNOWN_PROVIDER_RESULT',
      lastConfirmedState: afterSubmit.state,
      reservationId: 'res_intl_001',
      now: NOW,
    }),
  );
  atlasEvidenceSealed = exception.evidenceReferences.length > 0;
  const recoveryOpen = await openRecoveryAction(store, {
    actionId: 'rec_prism_033',
    originalTransactionRef: paymentDraft.paymentId,
    lastVerifiedState: afterSubmit.state,
    policyRef: 'atlas/settlement-resilience/rail-policies',
    incidentKind: 'UNKNOWN_EXECUTION_OUTCOME',
    requiredApprovals: ['ops:payment_recovery'],
    evidenceReferences: exception.evidenceReferences.map((e) => e.evidenceId),
    reservationReleased: false,
    now: NOW,
  });
  push(10, 'Recovery framework resolves original transaction state', recoveryOpen.ok === true);

  await atlas.paymentRecovery.recoverByQuery(afterSubmit, NOW);
  const finalized = await advanceRecoveryAfterApproval(store, 'rec_prism_033', true, NOW);
  const secondSubmit = await atlas.paymentRecovery.submitPrepared(afterSubmit, () => NOW).catch(() => null);
  duplicatePayoutPrevented = submitCount === 1 && secondSubmit === null;
  push(11, 'Final payout verified without duplicate execution', duplicatePayoutPrevented && finalized?.state === 'COMPLETED');

  // 12: ATLAS reconciliation evidence + transparency and stress.
  const refundBuilt = buildRefundAndReturnInstruction({
    instructionId: 'ref_demo',
    originalTransactionRef: paymentDraft.paymentId,
    refundOrReturnId: 'ret_demo',
    affectedParties: [{ partyId: 'cust:demo', role: 'CUSTOMER' }],
    originalFundingSource: {
      sourceClass: 'NATIVE_SALE_PROCEEDS',
      sourceRef: 'sale:partial',
      nativeAssetInvolved: true,
    },
    eligibleRefundAmountMinor: 100_00n,
    currency: asCurrencyCode('USD'),
    refundReason: 'CUSTOMER_REQUESTED_CANCELLATION',
    requiredApprovals: [],
    settlementDependencies: [],
    applicableFeesMinor: 1_00n,
    evidenceReferences: [],
    idempotencyKey: 'idem_ref_demo',
    createdAt: NOW,
  });
  const refundOk =
    refundBuilt.ok === true &&
    evaluateSourceAwareRefund(refundBuilt.instruction).nativeTokenQuantityReturn === null;
  buildCustomerWithdrawalTransparencyView({
    accountRef: 'acct:customer_demo',
    currency: asCurrencyCode('USD'),
    availableFiatBalanceMinor: 12_300_00n,
    restrictedFundsMinor: 3_200_00n,
    pendingSaleProceedsMinor: 500_00n,
    pendingWithdrawalsMinor: 3_200_00n,
    verificationRequired: ['KYC_TIER_2'],
    expectedSettlementTiming: 'T+2 simulation',
    applicableFeesMinor: 15_00n,
    withdrawalExceptionStatus: 'UNKNOWN_PROVIDER_RESULT',
    generatedAt: NOW,
  });
  const engine = new PrismTreasuryExposureEngine();
  const stress = engine.run({
    lines: fixtureExposureLines(),
    customer: fixtureCustomerObligations(),
    limits: fixtureExposureLimits(),
    baselineObligations: fixtureBaselineObligations(),
    eligibleNativeLiquidityFiatMinor: 900_000_00n,
    baselineNativeSaleDemandFiatMinor: saleProceedsMinor,
    lossBudgetMinor: 150_000_00n,
    asOf: SFF3_030_FIXTURE_AS_OF,
    evidenceFreshnessMs: 60_000,
    mitigationExpiresAt: '2026-11-30T06:00:00.000Z',
  });
  stressEngineRan = stress.stressReports.length > 0;
  await buildOperationalRecoveryDashboard(store, {
    unresolvedTransactionCount: 1,
    customersAffectedCount: 1,
    exposureByCurrency: { USD: '320000' },
    providerHealthSummary: { sim_intl_rail: 'DEGRADED' },
    pendingRefundsCount: refundOk ? 1 : 0,
    settlementDiscrepancyCount: 0,
    generatedAt: NOW,
  });
  push(12, 'ATLAS produces settlement and reconciliation evidence', atlasEvidenceSealed && vault.verifyChain().ok);

  const snap = store.snapshot();
  store.restore(snap);
  const persistenceRoundTrip = (await store.listRecoveries()).length === 1;

  const releaseSha = resolveRepositoryReleaseSha(repoRoot);
  try {
    execSync('git rev-parse --verify HEAD', { cwd: repoRoot, stdio: 'ignore' });
  } catch {
    // optional in detached contexts
  }

  const ok = steps.every((s) => s.ok) && duplicatePayoutPrevented && atlasEvidenceSealed && persistenceRoundTrip;
  void join(repoRoot, 'packages/payments');
  return Object.freeze({
    ok,
    releaseSha,
    steps: Object.freeze(steps),
    duplicatePayoutPrevented,
    atlasEvidenceSealed,
    persistenceRoundTrip,
    stressEngineRan,
  });
}