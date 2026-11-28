/**
 * SFF3-018 — Multi-institution ATLAS release-candidate orchestrator.
 */

import { asJurisdiction } from '../../../../domain/src/jurisdiction.ts';
import { asUtcInstant } from '../../../../domain/src/time.ts';
import { systemClock } from '../../../../config/src/clock.ts';
import { compileInstitutionalPolicy, evaluateInstitutionalPolicy } from '../../../../kernel/src/policy/institutional-impc/index.ts';
import { simulatedBankPolicyManifest } from '../../../../kernel/src/policy/institutional-impc/fixtures/simulated-bank.ts';
import { EvidenceGatedSpendabilityEngine } from '../engine.ts';
import { asSpendabilityRequestId } from '../ids.ts';
import { sealLedgerTwinRecord, hashLedgerSnapshot, hashProviderBalance } from '../ledger-twin.ts';
import { sha256Hex } from '../../../../security/src/hash.ts';
import type { AtlasHarness } from '../../../../sunrey-chain/src/atlas/harness.ts';
import { createAtlasHarness } from '../../../../sunrey-chain/src/atlas/harness.ts';
import { SIM_BANK_WEST_ID } from '../../../../sunrey-chain/src/atlas/simulator/fixtures.ts';
import {
  buildSettlementOptions,
  compareSettlementOptions,
  settlementCapsuleCommitmentId,
  type SettlementFinalityModel,
} from '../../../../sunrey-chain/src/atlas/release-candidate/conditional-settlement.ts';
import {
  evaluateAgentFirewall,
  type AgentInstruction,
} from '../../../../sunrey-chain/src/atlas/release-candidate/agent-firewall.ts';
import { AtlasMetricsCollector } from '../../../../sunrey-chain/src/atlas/release-candidate/metrics.ts';
import { AtlasWebhookHub } from '../../../../sunrey-chain/src/atlas/release-candidate/webhooks.ts';
import {
  captureSimulatorSnapshot,
  restoreSimulatorSnapshot,
  type AtlasSimulatorPersistenceSnapshot,
} from '../../../../sunrey-chain/src/atlas/release-candidate/persistence.ts';
import { reconcileInstitutionalLegs } from '../../../../sunrey-chain/src/atlas/release-candidate/reconciliation-mesh.ts';
import { evaluateProgrammableDeposit } from '../../../../sunrey-chain/src/atlas/release-candidate/programmable-deposit.ts';
import { issueAtlasSettlementCertificate, verifyAtlasSettlementCertificate } from './settlement-certificate.ts';
import type { SettlementLifecycleRecord } from './constants.ts';

export type { SettlementLifecycleRecord } from './constants.ts';

export type AtlasReleaseCandidateRuntime = {
  readonly harness: AtlasHarness;
  readonly metrics: AtlasMetricsCollector;
  readonly webhooks: AtlasWebhookHub;
  readonly settlements: Map<string, SettlementLifecycleRecord>;
  readonly spendability: EvidenceGatedSpendabilityEngine;
  lastSnapshot: AtlasSimulatorPersistenceSnapshot | null;
};

export function createAtlasReleaseCandidateRuntime(harness?: AtlasHarness): AtlasReleaseCandidateRuntime {
  const resolvedHarness = harness ?? createAtlasHarness();
  const clock = systemClock;
  const spendability = new EvidenceGatedSpendabilityEngine(clock, resolvedHarness.vault);
  const webhooks = new AtlasWebhookHub();
  webhooks.register({
    subscriptionId: 'sub:west-treasury',
    institutionId: SIM_BANK_WEST_ID,
    endpointUrl: 'https://simulation.invalid/webhooks/west',
    eventTypes: Object.freeze(['SETTLEMENT_FINALIZED', 'SETTLEMENT_FAILED', 'RECONCILIATION_COMPLETED']),
    signingSecretRef: 'simulation/atlas/webhook-west',
    active: true,
  });
  return {
    harness: resolvedHarness,
    metrics: new AtlasMetricsCollector(),
    webhooks,
    settlements: new Map<string, SettlementLifecycleRecord>(),
    spendability,
    lastSnapshot: null as AtlasSimulatorPersistenceSnapshot | null,
  };
}

export type CrossCurrencySettlementInput = {
  readonly correlationId: string;
  readonly agentInstruction: AgentInstruction;
  readonly accountId: string;
  readonly sourceCurrency: string;
  readonly targetCurrency: string;
  readonly amountMinorUnits: bigint;
  readonly counterpartyRef: string;
  readonly finalityModel: SettlementFinalityModel;
};

export type CrossCurrencySettlementResult = {
  readonly ok: boolean;
  readonly reasonCode: string;
  readonly settlementId: string | null;
  readonly certificateDigest: string | null;
  readonly reconciliationMatched: boolean;
};

function accountViewFromBalance(
  institutionId: string,
  accountId: string,
  currency: string,
  availableMinor: bigint,
  ledgerMinor: bigint,
  asOfUtc: string,
): import('../../../../treasury/src/atlas/types.ts').InstitutionalAccountFinancialView {
  return Object.freeze({
    institutionId,
    accountRef: accountId,
    currency,
    ledgerBalanceMinor: ledgerMinor,
    verifiedAvailableMinor: availableMinor,
    restrictedMinor: ledgerMinor > availableMinor ? ledgerMinor - availableMinor : 0n,
    availableAlreadyIncludesHolds: true,
    unsettledInboundMinor: 0n,
    allowUnsettledAsAvailable: false,
    accountStatus: 'ACTIVE',
    ownershipPrincipalId: 'principal:institutional_treasury',
    reconciliationStatus: 'MATCHED',
    evidenceObservedAt: asUtcInstant(asOfUtc),
    evidenceRef: `ev:${institutionId}:${accountId}`,
    sourceSequenceHash: sha256Hex(`${institutionId}:${asOfUtc}`).slice(0, 16),
    institutionAvailable: true,
  });
}

export async function runCrossCurrencyTreasurySettlement(
  runtime: AtlasReleaseCandidateRuntime,
  input: CrossCurrencySettlementInput,
): Promise<CrossCurrencySettlementResult> {
  const started = Date.now();
  const { gateway, vault } = runtime.harness;
  const { institutionId } = input.agentInstruction;

  const firewall = evaluateAgentFirewall(runtime.harness.simulators.treasuryAgents, input.agentInstruction);
  if (!firewall.allowed) {
    runtime.metrics.recordRejectedAgent();
    return Object.freeze({ ok: false, reasonCode: firewall.reasonCode, settlementId: null, certificateDigest: null, reconciliationMatched: false });
  }

  const balance = await gateway.getAvailableBalance(
    institutionId,
    { institutionId, accountId: input.accountId, currency: input.sourceCurrency },
    input.correlationId,
  );
  if (!balance.ok) {
    return Object.freeze({ ok: false, reasonCode: balance.error.code, settlementId: null, certificateDigest: null, reconciliationMatched: false });
  }
  runtime.metrics.recordFinancialStateFreshness(0);

  const policyNow = asUtcInstant(new Date().toISOString());
  const compiledPolicy = compileInstitutionalPolicy(
    Object.freeze({ ...simulatedBankPolicyManifest(), institutionId }),
    policyNow,
  );
  const policyDecision = evaluateInstitutionalPolicy({
    compiled: compiledPolicy,
    at: policyNow,
    simulation: true,
    facts: Object.freeze({
      actionType: 'EXECUTE_FX_QUOTE',
      currency: input.sourceCurrency,
      minorUnits: input.amountMinorUnits,
      settlementRail: 'FX_BRIDGE_SIM',
      beneficiaryClass: 'APPROVED_INSTITUTIONAL',
      beneficiaryKnown: true,
      jurisdiction: 'DE',
      accountClass: 'OPERATING',
      productId: 'prod_institutional_payments',
      institutionalStateAgeMs: 0,
    }),
  });

  const view = accountViewFromBalance(
    institutionId,
    input.accountId,
    input.sourceCurrency,
    balance.value.availableBalanceMinorUnits,
    balance.value.ledgerBalanceMinorUnits,
    balance.value.asOfUtc,
  );

  const twin = sealLedgerTwinRecord(
    Object.freeze({
      ledgerSnapshotHash: hashLedgerSnapshot({
        accountRef: view.accountRef,
        currency: view.currency,
        ledgerBalanceMinor: view.ledgerBalanceMinor,
        journalTipSeq: '42',
      }),
      providerBalanceHash: hashProviderBalance({
        provider: 'SIMULATED_INSTITUTIONAL_PROVIDER',
        externalAccount: view.accountRef,
        currency: view.currency,
        reportedMinor: view.ledgerBalanceMinor,
        availableMinor: view.verifiedAvailableMinor,
        reportedAt: view.evidenceObservedAt,
        evidenceSource: 'institutional-provider-runtime-v1',
      }),
      reconciliationConclusion: 'MATCHED',
      sequenceNumber: 1n,
      priorTwinHash: '0'.repeat(64),
      observedAt: view.evidenceObservedAt,
    }),
    view.evidenceRef,
  );

  const spendDecision = runtime.spendability.assess({
    request: Object.freeze({
      requestId: asSpendabilityRequestId(`sreq_${input.correlationId}`),
      institutionId,
      accountRef: input.accountId,
      currency: input.sourceCurrency,
      requestedAmountMinor: input.amountMinorUnits,
      economicActionType: 'AGENT_INITIATED_PAYMENT',
      authorizedPrincipalId: 'principal:institutional_treasury',
      agentId: input.agentInstruction.agentId,
      mandateRef: input.agentInstruction.mandateRef,
      counterpartyRef: input.counterpartyRef,
      jurisdiction: asJurisdiction('DE'),
      policyRef: input.agentInstruction.mandateRef,
      requestExpiresAt: asUtcInstant(new Date(Date.now() + 3_600_000).toISOString()),
    }),
    view,
    twin,
    agentLimits: Object.freeze({
      transactionLimitMinor: input.amountMinorUnits + 1n,
      dailyRemainingMinor: input.amountMinorUnits + 1n,
      mandateRevoked: false,
      policyRef: input.agentInstruction.mandateRef,
    }),
    accountType: 'INSTITUTIONAL_DDA',
    settlementRail: 'FX_BRIDGE_SIM',
  });

  const policyAllowsFx = policyDecision.decision === 'ALLOW';
  const spendabilityApproved = spendDecision.status === 'APPROVED';

  const settlementId = `stl:${sha256Hex(input.correlationId).slice(0, 20)}`;
  const options = compareSettlementOptions(
    buildSettlementOptions({
      settlementId,
      institutionId,
      amountMinorUnits: input.amountMinorUnits,
      sourceCurrency: input.sourceCurrency,
      targetCurrency: input.targetCurrency,
      policyAllowsFx,
      spendabilityApproved,
      finalityModel: input.finalityModel,
    }),
  );
  const selected = options.find((row) => row.eligible);
  if (!selected) {
    runtime.settlements.set(settlementId, Object.freeze({
      settlementId,
      institutionId,
      status: 'FAILED',
      sourceCurrency: input.sourceCurrency,
      targetCurrency: input.targetCurrency,
      amountMinorUnits: input.amountMinorUnits,
      certificateDigest: null,
      evidenceVaultRef: null,
      updatedAt: new Date().toISOString(),
    }));
    runtime.webhooks.emit({
      institutionId,
      eventType: 'SETTLEMENT_FAILED',
      payloadDigest: sha256Hex(settlementId),
      issuedAt: new Date().toISOString(),
      replayNonce: `${settlementId}:failed`,
    });
    return Object.freeze({ ok: false, reasonCode: 'NO_ELIGIBLE_SETTLEMENT_OPTION', settlementId, certificateDigest: null, reconciliationMatched: false });
  }

  const payment = await gateway.submitAuthorizedPayment(
    institutionId,
    {
      ref: { institutionId, accountId: input.accountId, currency: input.sourceCurrency },
      amountMinorUnits: input.amountMinorUnits,
      currency: input.sourceCurrency,
      beneficiaryReference: input.counterpartyRef,
      externalAuthorizationRef: `ea:sim:${input.correlationId}`,
    },
    input.correlationId,
    `idem:${input.correlationId}`,
  );

  if (!payment.ok) {
    return Object.freeze({ ok: false, reasonCode: payment.error.code, settlementId, certificateDigest: null, reconciliationMatched: false });
  }

  const capsuleCommitmentId = settlementCapsuleCommitmentId(settlementId, selected.optionId);
  const evidenceVaultRef = vault.list().at(-1)?.evidenceId ?? `ev:${settlementId}`;
  const issuedAt = new Date().toISOString();
  const certificate = issueAtlasSettlementCertificate({
    settlementId,
    institutionId,
    capsuleCommitmentId,
    evidenceVaultRef,
    issuedAt,
    correlationId: input.correlationId,
  });
  const verifyStart = Date.now();
  const verified = verifyAtlasSettlementCertificate(certificate, {
    settlementId,
    institutionId,
    capsuleCommitmentId,
    evidenceVaultRef,
    issuedAt,
    correlationId: input.correlationId,
  });
  runtime.metrics.recordCertificateIssued(Date.now() - verifyStart);
  if (!verified) {
    return Object.freeze({ ok: false, reasonCode: 'CERTIFICATE_VERIFICATION_FAILED', settlementId, certificateDigest: null, reconciliationMatched: false });
  }

  const reconciliation = reconcileInstitutionalLegs(
    `rec:${settlementId}`,
    input.correlationId,
    issuedAt,
    Object.freeze([
      Object.freeze({
        institutionId,
        accountRef: { institutionId, accountId: input.accountId, currency: input.sourceCurrency },
        ledgerMinorUnits: balance.value.ledgerBalanceMinorUnits,
        providerMinorUnits: balance.value.ledgerBalanceMinorUnits,
        currency: input.sourceCurrency,
      }),
    ]),
  );
  runtime.metrics.recordReconciliation(reconciliation.matched, reconciliation.unresolvedCount);
  runtime.webhooks.emit({
    institutionId,
    eventType: 'SETTLEMENT_FINALIZED',
    payloadDigest: certificate.certificateDigest,
    issuedAt,
    replayNonce: `${settlementId}:finalized`,
  });

  runtime.settlements.set(settlementId, Object.freeze({
    settlementId,
    institutionId,
    status: 'FINALIZED',
    sourceCurrency: input.sourceCurrency,
    targetCurrency: input.targetCurrency,
    amountMinorUnits: input.amountMinorUnits,
    certificateDigest: certificate.certificateDigest,
    evidenceVaultRef,
    updatedAt: issuedAt,
  }));

  runtime.metrics.recordSettlement(input.amountMinorUnits, Date.now() - started);
  runtime.metrics.recordLiquidityExposure(input.amountMinorUnits);
  runtime.metrics.recordProviderAvailability(true);

  evaluateProgrammableDeposit({
    instructionId: `pdep:${settlementId}`,
    institutionId,
    accountRef: { institutionId, accountId: 'acct-west-gbp', currency: 'GBP' },
    amountMinorUnits: 1n,
    purpose: 'post-settlement sweep',
    policyRef: 'policy:programmable-deposit-v1',
    authorizedBy: input.agentInstruction.agentId,
  });

  return Object.freeze({
    ok: true,
    reasonCode: 'SETTLEMENT_FINALIZED',
    settlementId,
    certificateDigest: certificate.certificateDigest,
    reconciliationMatched: reconciliation.matched,
  });
}

export function persistRuntimeSnapshot(runtime: AtlasReleaseCandidateRuntime): AtlasSimulatorPersistenceSnapshot {
  const snapshot = captureSimulatorSnapshot(runtime.harness);
  runtime.lastSnapshot = snapshot;
  return snapshot;
}

export function restoreRuntimeSnapshot(runtime: AtlasReleaseCandidateRuntime, snapshot: AtlasSimulatorPersistenceSnapshot): void {
  restoreSimulatorSnapshot(runtime.harness, snapshot);
  runtime.lastSnapshot = snapshot;
}